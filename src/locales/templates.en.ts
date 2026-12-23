import type { TemplateTexts } from '../templates';

// English text for board templates.

const BUG = `### Steps to reproduce
1.
2.
3.

### Expected result


### Actual result


### Environment
- **Platform:** PC / Console / Mobile
- **Frequency:** always / sometimes / once

### Logs, screenshots, video
`;

const FEATURE = `### Why
Which player problem it solves / what experience it creates.

### What to do
-

### Definition of done
- [ ] Works in a build
- [ ] Covered by a playtest
- [ ] No new errors in the logs

### Links
- Design doc:
`;

const ART = `### Asset
- **Type:** character / environment / UI / VFX / icon
- **Style / references:**
- **Resolution / poly count:**
- **Export format:**

### Where it is used
`;

const AUDIO = `### Sound
- **Type:** SFX / music / voice-over / ambience
- **Mood / references:**
- **Length / loop:**
- **Trigger:**
`;

const LEVEL = `### Level
- **Player goal:**
- **New mechanics:**
- **Approximate length:**
- **Key beats / events:**

### Layout
(link to the blockout or a sketch)
`;

const DESIGN = `### Mechanic / system
Short description.

### Rules
-

### Balance and parameters
| Parameter | Value |
|---|---|
|  |  |

### Open questions
-
`;

const TECH_DEBT = `### Problem
What is wrong now and how it gets in the way.

### Proposed solution


### Risks
`;

export const EN_TEMPLATES: TemplateTexts = {
  gamedev: {
    name: 'Game development',
    description: 'Features, bugs, art, audio, level design, playtests and milestones from prototype to release.',
    columns: { backlog: 'Backlog', todo: 'To do', progress: 'In progress', review: 'Review', qa: 'QA / Playtest', done: 'Done' },
    types: {
      epic: { name: 'Epic', template: '### Goal\n\n### Scope\n- \n\n### Done when\n- ' },
      feature: { name: 'Feature', template: FEATURE, checklist: ['Design approved', 'Implementation', 'Code review', 'Playtest'] },
      bug: { name: 'Bug', template: BUG, checklist: ['Reproduced', 'Root cause found', 'Fixed', 'Verified in a build'] },
      task: { name: 'Task' },
      art: { name: 'Art', template: ART, checklist: ['Sketch', 'Concept approved', 'Final asset', 'Imported into the engine'] },
      audio: { name: 'Audio', template: AUDIO, checklist: ['Draft', 'Final mix', 'Integrated into the engine'] },
      level: { name: 'Level design', template: LEVEL, checklist: ['Blockout', 'Gameplay pass', 'Art pass', 'Lighting', 'Optimization'] },
      design: { name: 'Game design', template: DESIGN },
      techdebt: { name: 'Tech debt', template: TECH_DEBT },
    },
    labels: ['prototype', 'polish', 'crash', 'performance', 'balance', 'localization', 'blocker', 'playtest'],
    components: ['Gameplay', 'Graphics', 'Animation', 'Audio', 'UI/UX', 'AI', 'Networking', 'Physics', 'Narrative', 'Tools', 'Build/CI'],
    versions: {
      proto: { name: 'Prototype', description: 'Core mechanic validated' },
      slice: { name: 'Vertical Slice', description: 'One level at final quality' },
      alpha: { name: 'Alpha', description: 'Feature complete' },
      beta: { name: 'Beta', description: 'Content complete, polish and bug fixing' },
      release: { name: 'Release 1.0', description: 'Store launch' },
    },
    fields: {
      details: 'Production',
      reporterId: 'Reported by',
      type: 'Discipline',
      labels: 'Tags',
      components: 'Game system',
      fixVersionId: 'Milestone',
      dueDate: 'Deadline',
    },
    viewNames: { releases: 'Milestones' },
    samples: [
      {
        title: 'Core gameplay loop',
        type: 'epic',
        status: 'progress',
        priority: 'high',
        version: 'v-slice',
        description: '### Goal\nThe player explores a level, gathers resources and upgrades the character.\n\n### Scope\n- Character controls\n- Resource gathering\n- Upgrade shop',
      },
      {
        title: 'Character controller: run, jump, dash',
        type: 'feature',
        status: 'progress',
        priority: 'high',
        version: 'v-slice',
        epic: 'Core gameplay loop',
        components: ['Gameplay'],
        storyPoints: 5,
        estimate: '3d',
        assignToMe: true,
        checklist: [
          ['Design approved', true],
          ['Implementation', true],
          ['Code review', false],
          ['Playtest', false],
        ],
      },
      {
        title: 'Player falls through the floor on level 2',
        type: 'bug',
        status: 'todo',
        priority: 'highest',
        version: 'v-slice',
        components: ['Physics'],
        labels: ['crash', 'blocker'],
        build: '0.3.1 (1187)',
        description: BUG.replace('1. \n2. \n3. ', '1. Load level 2\n2. Walk to the bridge\n3. Dash downwards'),
        storyPoints: 2,
      },
      {
        title: 'Main character concept art',
        type: 'art',
        status: 'review',
        priority: 'medium',
        version: 'v-slice',
        components: ['Graphics'],
        storyPoints: 3,
        checklist: [
          ['Sketch', true],
          ['Concept approved', false],
          ['Final asset', false],
          ['Imported into the engine', false],
        ],
      },
      { title: 'Footstep sounds for different surfaces', type: 'audio', status: 'backlog', priority: 'low', version: 'v-alpha', components: ['Audio'], labels: ['polish'] },
      { title: 'Tutorial level blockout', type: 'level', status: 'qa', priority: 'high', version: 'v-slice', epic: 'Core gameplay loop', components: ['Gameplay'], labels: ['playtest'], storyPoints: 5, dueInDays: 5 },
      { title: 'Save system: format and migrations', type: 'techdebt', status: 'backlog', priority: 'medium', version: 'v-alpha', components: ['Tools'] },
      { title: 'Upgrade shop economy balance', type: 'design', status: 'todo', priority: 'medium', version: 'v-alpha', epic: 'Core gameplay loop', labels: ['balance'] },
      { title: 'Main menu and pause screen', type: 'feature', status: 'done', priority: 'medium', version: 'v-proto', components: ['UI/UX'], storyPoints: 3 },
    ],
  },

  home: {
    name: 'Home & life',
    description: 'Chores, shopping, repairs, finances, health and events — for yourself or the whole family.',
    columns: { ideas: 'Ideas', planned: 'Planned', week: 'This week', doing: 'In progress', waiting: 'Waiting', done: 'Done' },
    types: {
      goal: { name: 'Goal', template: '### What I want to achieve\n\n### Steps\n- \n\n### By when\n' },
      chore: { name: 'Chore' },
      shopping: { name: 'Shopping', template: '- **Where to buy:** \n- **Budget:** \n' },
      repair: { name: 'Repair', template: '### What is broken / what to do\n\n\n### What you need\n- \n\n### Handyman / contacts\n- \n\n### Budget\n- \n' },
      finance: { name: 'Finance', template: '- **Amount:** \n- **Due date:** \n- **How to pay:** \n- **Receipt:** \n' },
      health: { name: 'Health', template: '- **Doctor / clinic:** \n- **Date and time:** \n- **What to bring:** \n- **Results / prescriptions:** \n' },
      event: { name: 'Event', template: '- **When:** \n- **Where:** \n- **Who is coming:** \n- **What to prepare:** \n' },
      learn: { name: 'Learning / hobby' },
    },
    labels: ['urgent', 'recurring', 'together', 'weekend', 'budget'],
    components: ['Kitchen', 'Bathroom', 'Living room', 'Bedroom', 'Garden', 'Car', 'Kids', 'Pets', 'Documents'],
    versions: {},
    monthDescription: 'Things to do this month',
    fields: {
      details: 'About this task',
      assigneeId: 'Who does it',
      reporterId: 'Added by',
      priority: 'Importance',
      type: 'Category',
      components: 'Room / area',
      fixVersionId: 'Month',
      epicId: 'Goal',
      storyPoints: 'Effort',
      estimate: 'Time needed',
      dueDate: 'By when',
    },
    viewNames: { releases: 'Months' },
    samples: [
      { title: 'Get ready for the holidays', type: 'goal', status: 'planned', priority: 'medium', version: '$m1' },
      {
        title: 'Weekly groceries',
        type: 'shopping',
        status: 'week',
        priority: 'high',
        components: ['Kitchen'],
        labels: ['recurring'],
        dueInDays: 1,
        assignToMe: true,
        checklist: [
          ['Milk', false],
          ['Bread', true],
          ['Vegetables', false],
          ['Chicken', false],
          ['Coffee', false],
        ],
      },
      {
        title: 'Fix the dripping kitchen tap',
        type: 'repair',
        status: 'doing',
        priority: 'high',
        components: ['Kitchen'],
        version: '$m0',
        estimate: '2h',
        checklist: [
          ['Buy a cartridge', true],
          ['Shut off the water', false],
          ['Replace the cartridge', false],
        ],
      },
      { title: 'Pay utility bills', type: 'finance', status: 'week', priority: 'highest', labels: ['recurring', 'urgent'], version: '$m0', dueInDays: 3 },
      { title: 'Book a dentist appointment', type: 'health', status: 'planned', priority: 'medium', version: '$m0' },
      { title: 'Presents for the family', type: 'shopping', status: 'ideas', priority: 'medium', epic: 'Get ready for the holidays', version: '$m1', labels: ['together'] },
      {
        title: 'Deep cleaning',
        type: 'chore',
        status: 'planned',
        priority: 'low',
        epic: 'Get ready for the holidays',
        version: '$m1',
        labels: ['weekend', 'together'],
        checklist: [
          ['Windows', false],
          ['Cupboards', false],
          ['Balcony', false],
        ],
      },
      { title: 'Waiting for the vacuum cleaner delivery', type: 'shopping', status: 'waiting', priority: 'low', components: ['Living room'] },
      { title: 'Switch to winter tyres', type: 'chore', status: 'done', priority: 'high', components: ['Car'], version: '$m0' },
      { title: 'Take an online photography course', type: 'learn', status: 'ideas', priority: 'lowest' },
    ],
  },

  software: {
    name: 'Software development',
    description: 'Classic Jira workflow: stories, tasks, bugs, epics, code review and releases.',
    columns: { todo: 'To do', progress: 'In progress', review: 'In review', done: 'Done' },
    types: {
      epic: { name: 'Epic' },
      story: { name: 'Story', template: '**As a** <role>, **I want** <action>, **so that** <value>.\n\n### Acceptance criteria\n- [ ] \n' },
      task: { name: 'Task' },
      bug: { name: 'Bug', template: '### Steps to reproduce\n1. \n\n### Expected result\n\n\n### Actual result\n\n\n### Environment\n- Version: \n- OS / browser: \n' },
    },
    labels: ['frontend', 'backend', 'devops', 'ux', 'security'],
    components: ['API', 'Web', 'Mobile', 'Infrastructure'],
    versions: {
      v1: { name: '1.0', description: '' },
      v1_1: { name: '1.1', description: '' },
    },
    fields: {
      details: 'Issue details',
      components: 'Component',
      fixVersionId: 'Release',
      estimate: 'Original estimate',
    },
    samples: [
      { title: 'Sign-up and login', type: 'epic', status: 'progress', version: 'v1' },
      { title: 'As a user, I want to sign in with GitHub', type: 'story', status: 'progress', epic: 'Sign-up and login', version: 'v1', storyPoints: 3, assignToMe: true },
      { title: 'Log out button does not work in Safari', type: 'bug', status: 'todo', priority: 'high', version: 'v1', storyPoints: 1 },
      { title: 'Set up CI for pull requests', type: 'task', status: 'done', components: ['Infrastructure'], version: 'v1' },
    ],
  },

  media: {
    name: 'Movies, series & games',
    description: 'What to watch and play next: covers, release dates, ratings and where to find it.',
    columns: { soon: 'Coming soon', wishlist: 'Wishlist', next: 'Up next', progress: 'Watching / playing', done: 'Finished', dropped: 'Dropped' },
    types: {
      franchise: { name: 'Franchise', template: '### What is in it\n- \n\n### Order to watch / play\n1. \n' },
      movie: { name: 'Movie', template: '- **Director:** \n- **Cast:** \n- **Where to watch:** \n- **Trailer:** \n\n### Why watch it\n\n\n### Impressions\n' },
      series: { name: 'Series', template: '- **Seasons:** \n- **Where to watch:** \n- **Trailer:** \n\n### Why watch it\n\n\n### Impressions\n' },
      game: {
        name: 'Game',
        template: '- **Developer:** \n- **Platforms:** \n- **Store page:** \n- **Trailer:** \n\n### Why play it\n\n\n### Impressions\n',
        checklist: ['Main story', 'Side content', '100% / all achievements'],
      },
    },
    labels: ['sci-fi', 'fantasy', 'drama', 'comedy', 'thriller', 'horror', 'animation', 'documentary', 'rpg', 'co-op'],
    components: ['Cinema', 'TV', 'Netflix', 'YouTube', 'PC', 'PlayStation', 'Xbox', 'Switch'],
    versions: {},
    monthDescription: 'What to watch and play this month',
    fields: {
      details: 'About it',
      assigneeId: 'Who',
      reporterId: 'Added by',
      priority: 'Interest',
      type: 'Format',
      labels: 'Genres',
      components: 'Platform',
      fixVersionId: 'Plan for',
      epicId: 'Franchise',
      storyPoints: 'My rating',
      estimate: 'Length',
      dueDate: 'Available until',
    },
    hints: { storyPoints: '1–10', estimate: 'e.g. 2 h 10 min, 3 seasons, 40 h' },
    values: {
      priority: { highest: "Can't wait", high: 'Really want', medium: 'Interested', low: 'Maybe', lowest: 'Someday' },
      nobody: 'Nobody yet',
      me: 'For me',
    },
    viewNames: { releases: 'Monthly plan' },
    samples: [
      {
        title: 'The Witcher universe',
        type: 'franchise',
        status: 'wishlist',
        priority: 'high',
        description: 'Everything from one world in one place: open the franchise to see its movies, series and games.',
      },
      {
        title: 'The Witcher 3: Wild Hunt',
        type: 'game',
        status: 'done',
        priority: 'high',
        epic: 'The Witcher universe',
        released: '2015-05-19',
        labels: ['rpg', 'fantasy'],
        components: ['PC'],
        storyPoints: 10,
        estimate: '100 h',
        checklist: [
          ['Main story', true],
          ['Side content', true],
          ['100% / all achievements', false],
        ],
      },
      { title: 'The Witcher', type: 'series', status: 'wishlist', epic: 'The Witcher universe', released: '2019-12-20', labels: ['fantasy'], components: ['Netflix'] },
      {
        title: 'Interstellar',
        type: 'movie',
        status: 'next',
        priority: 'highest',
        released: '2014-11-07',
        labels: ['sci-fi', 'drama'],
        version: '$m0',
        estimate: '2 h 49 min',
        description: '- **Director:** Christopher Nolan\n- **Cast:** Matthew McConaughey, Anne Hathaway, Jessica Chastain\n- **Where to watch:** \n- **Trailer:** \n\n### Why watch it\n\n\n### Impressions\n',
      },
      {
        title: 'Breaking Bad',
        type: 'series',
        status: 'progress',
        priority: 'high',
        released: '2008-01-20',
        labels: ['drama', 'thriller'],
        estimate: '5 seasons',
        assignToMe: true,
        checklist: [
          ['Season 1', true],
          ['Season 2', true],
          ['Season 3', false],
          ['Season 4', false],
          ['Season 5', false],
        ],
      },
      { title: 'Spirited Away', type: 'movie', status: 'wishlist', released: '2001-07-20', labels: ['animation', 'fantasy'], estimate: '2 h 5 min' },
      { title: 'Hollow Knight', type: 'game', status: 'wishlist', priority: 'low', released: '2017-02-24', components: ['Switch'], version: '$m1', estimate: '40 h' },
      {
        title: 'Next season of a favourite show',
        type: 'series',
        status: 'soon',
        priority: 'high',
        releaseInDays: 40,
        description: 'The card shows the release date, highlighted until it is out. Once it is, drag the card to Wishlist or Up next.',
      },
      { title: 'The game you pre-ordered', type: 'game', status: 'soon', priority: 'highest', releaseInDays: 12, components: ['PC'], assignToMe: true },
    ],
  },

  todo: {
    name: 'To-do list',
    description: 'A simple list instead of columns: My Day, important and planned tasks, your own lists in folders, steps and due dates.',
    columns: { todo: 'To do', done: 'Completed' },
    types: { task: { name: 'Task' } },
    labels: ['quick', 'waiting'],
    components: ['Home', 'Work'],
    versions: {
      groceries: { name: 'Groceries', description: '' },
      house: { name: 'Around the house', description: '' },
      project: { name: 'Current project', description: '' },
    },
    fields: { details: 'About the task', assigneeId: 'Who does it', labels: 'Categories', fixVersionId: 'List' },
    viewNames: { board: 'Tasks' },
    samples: [
      { title: 'Click the circle to complete a task', type: 'task', status: 'todo', myDay: true },
      { title: 'Click a task to add steps, a due date and notes', type: 'task', status: 'todo', myDay: true, checklist: [['Open the task', true], ['Add a step', false]] },
      { title: 'Milk, bread, fruit', type: 'task', status: 'todo', version: 'l-groceries' },
      { title: 'Birthday present', type: 'task', status: 'todo', version: 'l-groceries', dueInDays: 6 },
      { title: 'Pay the electricity bill', type: 'task', status: 'todo', version: 'l-house', priority: 'high', dueInDays: 2, labels: ['quick'] },
      { title: 'Water the plants', type: 'task', status: 'done', version: 'l-house' },
      { title: 'Prepare the presentation', type: 'task', status: 'todo', version: 'l-project', dueInDays: 5, checklist: [['Outline', true], ['Slides', false], ['Rehearse', false]] },
    ],
  },

  blank: {
    name: 'Blank board',
    description: 'Three columns and basic issue types — customize everything to fit.',
    columns: { todo: 'To do', progress: 'In progress', done: 'Done' },
    types: { epic: { name: 'Epic' }, task: { name: 'Task' }, bug: { name: 'Bug' } },
    labels: [],
    components: [],
    versions: {},
    samples: [],
  },
};
