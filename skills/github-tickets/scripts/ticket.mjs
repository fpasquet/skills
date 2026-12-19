#!/usr/bin/env node
// Lit et règle les champs d'un ticket GitHub que `gh issue edit` ne sait pas toujours régler :
// type du ticket, champs d'un projet (Status…) et champs de ticket de l'organisation (Priority…).
// `show` donne aussi ses liens : parent, sous-tickets, tickets qui le bloquent et qu'il bloque.
// Aucune dépendance : passe par `gh api graphql` (gh connecté, portée `project` pour les projets).
import { execFileSync } from 'node:child_process';

const USAGE = `Usage :
  node ticket.mjs show <ticket> [--project <propriétaire>/<numéro>]
  node ticket.mjs set <ticket> <Champ>=<Valeur>... [--project <propriétaire>/<numéro>]

<ticket> : URL, <propriétaire>/<dépôt>#<n>, ou <n> (dépôt courant).
Champs : Type (type du ticket), un champ du projet (Status…), un champ de ticket de l'organisation (Priority…).
Valeur vide (Priority=) : efface le champ.
Projet : --project, sinon GITHUB_TICKETS_PROJECT, sinon le seul projet où se trouve le ticket.`;

function fail(message) {
  console.error(message);
  process.exit(1);
}

function gh(args) {
  try {
    return execFileSync('gh', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  } catch (error) {
    fail(`gh ${args.slice(0, 2).join(' ')} : ${(error.stderr || error.message).trim()}`);
  }
}

function graphql(query, variables = {}) {
  const args = ['api', 'graphql', '-f', `query=${query}`];
  for (const [name, value] of Object.entries(variables)) {
    args.push(typeof value === 'number' ? '-F' : '-f', `${name}=${value}`);
  }
  const { data, errors } = JSON.parse(gh(args));
  if (errors?.length) fail(errors.map((error) => error.message).join('\n'));
  return data;
}

function parseTicket(value) {
  const url = value.match(/github\.com\/([^/]+)\/([^/]+)\/issues\/(\d+)/);
  if (url) return { owner: url[1], repo: url[2], number: Number(url[3]) };
  const full = value.match(/^([^/\s]+)\/([^#\s]+)#(\d+)$/);
  if (full) return { owner: full[1], repo: full[2], number: Number(full[3]) };
  const short = value.match(/^#?(\d+)$/);
  if (!short) fail(`Ticket illisible : ${value}\n\n${USAGE}`);
  const [owner, repo] = gh(['repo', 'view', '--json', 'nameWithOwner', '-q', '.nameWithOwner']).trim().split('/');
  return { owner, repo, number: Number(short[1]) };
}

const FIELD = '... on ProjectV2FieldCommon { name }';
const LINKED = 'number title state repository { nameWithOwner }';
const ISSUE = `query($owner: String!, $repo: String!, $number: Int!) {
  repository(owner: $owner, name: $repo) {
    issue(number: $number) {
      id number title state url
      issueType { name }
      labels(first: 50) { nodes { name } }
      assignees(first: 10) { nodes { login } }
      parent { ${LINKED} }
      subIssuesSummary { total completed }
      subIssues(first: 20) { nodes { ${LINKED} } }
      blockedBy(first: 20) { nodes { ${LINKED} } }
      blocking(first: 20) { nodes { ${LINKED} } }
      issueFieldValues(first: 20) { nodes {
        ... on IssueFieldSingleSelectValue { name field { ... on IssueFieldSingleSelect { name } } }
        ... on IssueFieldTextValue { value field { ... on IssueFieldText { name } } }
        ... on IssueFieldDateValue { value field { ... on IssueFieldDate { name } } }
        ... on IssueFieldNumberValue { value field { ... on IssueFieldNumber { name } } }
      } }
      projectItems(first: 10) { nodes {
        id
        project { id number title owner { ... on Organization { login } ... on User { login } } }
        fieldValues(first: 30) { nodes {
          ... on ProjectV2ItemFieldSingleSelectValue { name field { ${FIELD} } }
          ... on ProjectV2ItemFieldTextValue { text field { ${FIELD} } }
          ... on ProjectV2ItemFieldNumberValue { number field { ${FIELD} } }
          ... on ProjectV2ItemFieldDateValue { date field { ${FIELD} } }
        } }
      } }
    }
  }
}`;

function readIssue(ticket) {
  const issue = graphql(ISSUE, ticket).repository?.issue;
  if (!issue) fail(`Ticket introuvable : ${ticket.owner}/${ticket.repo}#${ticket.number}`);
  return issue;
}

function projectOption(argv) {
  const index = argv.indexOf('--project');
  const value = index >= 0 ? argv.splice(index, 2)[1] : process.env.GITHUB_TICKETS_PROJECT;
  if (!value) return null;
  const match = value.match(/^(?:https:\/\/github\.com\/(?:orgs|users)\/)?([^/\s]+)\/(?:projects\/)?(\d+)\/?$/);
  if (!match) fail(`Projet illisible : ${value} (attendu : <propriétaire>/<numéro>)`);
  return { owner: match[1], number: Number(match[2]) };
}

const PROJECT_FIELDS = `fields(first: 50) { nodes {
  ... on ProjectV2FieldCommon { id name dataType }
  ... on ProjectV2SingleSelectField { options { id name } }
} }`;

function readProject({ owner, number }) {
  // repositoryOwner répond pour une organisation comme pour une personne : interroger organization() sur une personne
  // est une erreur, qui arrêterait le script avant d'essayer user().
  const data = graphql(
    `query($owner: String!, $number: Int!) {
      repositoryOwner(login: $owner) { ... on ProjectV2Owner { projectV2(number: $number) { id number title ${PROJECT_FIELDS} } } }
    }`,
    { owner, number },
  );
  const project = data?.repositoryOwner?.projectV2;
  if (!project) fail(`Projet introuvable : ${owner}/${number}`);
  return project;
}

/** Le projet visé : celui donné, sinon le seul où se trouve le ticket. */
function targetProject(issue, option) {
  if (option) return readProject(option);
  const projects = issue.projectItems.nodes.map((item) => item.project);
  if (projects.length === 1) return readProject({ owner: projects[0].owner.login, number: projects[0].number });
  if (projects.length === 0) return null;
  fail(
    `Le ticket est dans plusieurs projets : ${projects.map((p) => `${p.owner.login}/${p.number}`).join(', ')}. Préciser --project.`,
  );
}

/** Un ticket lié, court : `#n` dans le même dépôt, `<propriétaire>/<dépôt>#n` ailleurs, puis son état. */
function linked(issue, other) {
  const repo = other.repository.nameWithOwner;
  const here = issue.url.includes(`github.com/${repo}/issues/`);
  return `${here ? '' : repo}#${other.number} ${other.title} (${other.state.toLowerCase()})`;
}

const same = (a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }) === 0;

function show(issue) {
  const fields = issue.issueFieldValues.nodes
    .filter((value) => value.field)
    .map((value) => `${value.field.name}=${value.name ?? value.value}`);
  console.log(`#${issue.number} ${issue.title} (${issue.state.toLowerCase()})`);
  console.log(issue.url);
  console.log(`Type : ${issue.issueType?.name ?? '-'}`);
  console.log(`Labels : ${issue.labels.nodes.map((label) => label.name).join(', ') || '-'}`);
  console.log(`Assignés : ${issue.assignees.nodes.map((person) => person.login).join(', ') || '-'}`);
  console.log(`Champs du ticket : ${fields.join(', ') || '-'}`);
  if (issue.parent) console.log(`Parent : ${linked(issue, issue.parent)}`);
  const { total, completed } = issue.subIssuesSummary;
  if (total) console.log(`Sous-tickets (${completed}/${total} terminés) : ${issue.subIssues.nodes.map((sub) => linked(issue, sub)).join(' ; ')}`);
  // Un ticket bloquant fermé ne bloque plus : seuls les ouverts empêchent de prendre le ticket.
  const open = issue.blockedBy.nodes.filter((other) => other.state === 'OPEN');
  if (issue.blockedBy.nodes.length) {
    console.log(`Bloqué par${open.length ? '' : ' (tous fermés)'} : ${issue.blockedBy.nodes.map((other) => linked(issue, other)).join(' ; ')}`);
  }
  if (issue.blocking.nodes.length) console.log(`Bloque : ${issue.blocking.nodes.map((other) => linked(issue, other)).join(' ; ')}`);
  for (const item of issue.projectItems.nodes) {
    const values = item.fieldValues.nodes
      .filter((value) => value.field && !['Title'].includes(value.field.name))
      .map((value) => `${value.field.name}=${value.name ?? value.text ?? value.number ?? value.date}`);
    const { owner, number, title } = item.project;
    console.log(`Projet ${owner.login}/${number} « ${title} » : ${values.join(', ') || '-'}`);
  }
}

function setType(ticket, issue, value) {
  if (value === '') {
    graphql(`mutation($id: ID!) { updateIssueIssueType(input: { issueId: $id, issueTypeId: null }) { clientMutationId } }`, {
      id: issue.id,
    });
    return 'Type effacé';
  }
  const types = graphql(
    `query($owner: String!, $repo: String!) { repository(owner: $owner, name: $repo) { issueTypes(first: 30) { nodes { id name } } } }`,
    ticket,
  ).repository.issueTypes?.nodes ?? [];
  const type = types.find((candidate) => same(candidate.name, value));
  if (!type) fail(`Type inconnu : ${value} (types : ${types.map((t) => t.name).join(', ') || 'aucun'})`);
  graphql(
    `mutation($id: ID!, $type: ID!) { updateIssueIssueType(input: { issueId: $id, issueTypeId: $type }) { clientMutationId } }`,
    { id: issue.id, type: type.id },
  );
  return `Type=${type.name}`;
}

/** L'élément du ticket dans le projet, ajouté s'il n'y est pas encore. */
function itemIn(project, issue) {
  const item = issue.projectItems.nodes.find((candidate) => candidate.project.id === project.id);
  if (item) return item.id;
  const data = graphql(
    `mutation($project: ID!, $content: ID!) { addProjectV2ItemById(input: { projectId: $project, contentId: $content }) { item { id } } }`,
    { project: project.id, content: issue.id },
  );
  const id = data.addProjectV2ItemById.item.id;
  issue.projectItems.nodes.push({ id, project });
  return id;
}

const PROJECT_VALUE = {
  TEXT: (value) => ({ key: 'text', value }),
  NUMBER: (value) => ({ key: 'number', value: Number(value) }),
  DATE: (value) => ({ key: 'date', value }),
};

function setProjectField(project, issue, field, value) {
  // Un champ de ticket de l'organisation montré dans le projet y apparaît sans options : il se règle sur le ticket.
  if (field.dataType === 'SINGLE_SELECT' && field.options.length === 0) return null;
  const item = itemIn(project, issue);
  const ids = { project: project.id, item, field: field.id };
  if (value === '') {
    graphql(
      `mutation($project: ID!, $item: ID!, $field: ID!) { clearProjectV2ItemFieldValue(input: { projectId: $project, itemId: $item, fieldId: $field }) { clientMutationId } }`,
      ids,
    );
    return `${field.name} effacé`;
  }
  let input;
  let shown = value;
  if (field.dataType === 'SINGLE_SELECT') {
    const option = field.options.find((candidate) => same(candidate.name, value));
    if (!option) fail(`${field.name} : option inconnue « ${value} » (${field.options.map((o) => o.name).join(', ')})`);
    input = { singleSelectOptionId: option.id };
    shown = option.name;
  } else if (PROJECT_VALUE[field.dataType]) {
    const { key, value: typed } = PROJECT_VALUE[field.dataType](value);
    if (Number.isNaN(typed)) fail(`${field.name} attend un nombre`);
    input = { [key]: typed };
  } else {
    return null;
  }
  const [[key, typed]] = Object.entries(input);
  const type = { singleSelectOptionId: 'String', text: 'String', number: 'Float', date: 'Date' }[key];
  graphql(
    `mutation($project: ID!, $item: ID!, $field: ID!, $value: ${type}!) {
      updateProjectV2ItemFieldValue(input: { projectId: $project, itemId: $item, fieldId: $field, value: { ${key}: $value } }) { clientMutationId }
    }`,
    { ...ids, value: typed },
  );
  return `${field.name}=${shown}`;
}

function orgIssueFields(owner) {
  const data = graphql(
    `query($owner: String!) { repositoryOwner(login: $owner) { ... on Organization { issueFields(first: 50) { nodes {
      __typename
      ... on IssueFieldSingleSelect { id name options { id name } }
      ... on IssueFieldText { id name }
      ... on IssueFieldDate { id name }
      ... on IssueFieldNumber { id name }
    } } } } }`,
    { owner },
  );
  // Une personne n'a pas de champs de ticket : seuls ceux du projet s'appliquent.
  return data?.repositoryOwner?.issueFields?.nodes ?? [];
}

function setIssueField(issue, field, value) {
  let entry;
  let shown = value;
  if (value === '') entry = { fieldId: field.id, delete: true };
  else if (field.__typename === 'IssueFieldSingleSelect') {
    const option = field.options.find((candidate) => same(candidate.name, value));
    if (!option) fail(`${field.name} : option inconnue « ${value} » (${field.options.map((o) => o.name).join(', ')})`);
    entry = { fieldId: field.id, singleSelectOptionId: option.id };
    shown = option.name;
  } else if (field.__typename === 'IssueFieldNumber') entry = { fieldId: field.id, numberValue: Number(value) };
  else if (field.__typename === 'IssueFieldDate') entry = { fieldId: field.id, dateValue: value };
  else entry = { fieldId: field.id, textValue: value };
  // Une liste d'objets ne passe pas par -f : la requête porte la valeur, échappée en JSON.
  const literal = Object.entries(entry)
    .map(([key, typed]) => `${key}: ${JSON.stringify(typed)}`)
    .join(', ');
  graphql(
    `mutation($id: ID!) { setIssueFieldValue(input: { issueId: $id, issueFields: [{ ${literal} }] }) { clientMutationId } }`,
    { id: issue.id },
  );
  return value === '' ? `${field.name} effacé` : `${field.name}=${shown}`;
}

function set(ticket, issue, pairs, option) {
  if (pairs.length === 0) fail(USAGE);
  let project;
  let issueFields;
  for (const pair of pairs) {
    const equal = pair.indexOf('=');
    if (equal <= 0) fail(`Attendu <Champ>=<Valeur> : ${pair}`);
    const name = pair.slice(0, equal).trim();
    const value = pair.slice(equal + 1).trim();
    if (same(name, 'Type')) {
      console.log(setType(ticket, issue, value));
      continue;
    }
    project ??= targetProject(issue, option);
    const projectField = project?.fields.nodes.find((field) => field.name && same(field.name, name));
    const done = projectField && setProjectField(project, issue, projectField, value);
    if (done) {
      console.log(done);
      continue;
    }
    issueFields ??= orgIssueFields(ticket.owner);
    const issueField = issueFields.find((field) => field.name && same(field.name, name));
    if (!issueField) {
      const known = [...(project?.fields.nodes ?? []).map((f) => f.name), ...issueFields.map((f) => f.name)];
      fail(`Champ inconnu : ${name}${project ? '' : ' (ticket dans aucun projet : préciser --project)'}\nChamps : ${known.filter(Boolean).join(', ')}`);
    }
    console.log(setIssueField(issue, issueField, value));
  }
}

const argv = process.argv.slice(2);
const option = projectOption(argv);
const [command, target, ...rest] = argv;
if (!['show', 'set'].includes(command) || !target) fail(USAGE);
const ticket = parseTicket(target);
const issue = readIssue(ticket);
if (command === 'show') show(issue);
else set(ticket, issue, rest, option);
