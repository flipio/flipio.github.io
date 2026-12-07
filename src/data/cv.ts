export interface Experience {
  role: string;
  org: string;
  orgUrl?: string;
  /** `YYYY-MM` */
  start: string;
  /** `YYYY-MM`, or `null` for the current role. */
  end: string | null;
  text: string;
  highlights: string[];
  /** Shown on the home page's career strip. */
  timeline: boolean;
  /** Shorter names for the career strip. */
  short?: { org: string; role: string };
}

export interface Education {
  when: string;
  title: string;
  text: string;
}

export interface SkillGroup {
  group: string;
  items: string[];
}

export interface Cv {
  summary: string;
  /** Newest first. */
  experience: Experience[];
  education: Education[];
  skills: SkillGroup[];
  outside: string;
}

export const cv = {
  summary:
    'Software engineer with a strong focus on javascript, helping build an AI platform for the retail industry. I work mostly on scalable web apps, and now and then on CLIs and data-processing backends.',
  experience: [
    {
      role: 'Senior engineering manager',
      org: 'Everseen',
      orgUrl: 'https://www.everseen.com',
      start: '2024-03',
      end: null,
      text: 'Building new products and managing teams.',
      highlights: [],
      timeline: true,
      short: { org: 'Everseen', role: 'Senior eng. manager' },
    },
    {
      role: 'Head of frontend',
      org: 'Everseen',
      orgUrl: 'https://www.everseen.com',
      start: '2020-03',
      end: '2024-03',
      text: 'I worked on the Everseen platform, designing and building new products.',
      highlights: [],
      timeline: true,
      short: { org: 'Everseen', role: 'Head of frontend' },
    },
    {
      role: 'Software developer',
      org: 'Sysdig',
      orgUrl: 'https://sysdig.com',
      start: '2018-09',
      end: '2020-02',
      text: 'I worked on the Sysdig monitoring platform, building Ember and React components and custom data visualization components.',
      highlights: [],
      timeline: true,
      short: { org: 'Sysdig', role: 'Developer' },
    },
    {
      role: 'Software developer',
      org: 'Game Credits',
      start: '2018-03',
      end: '2018-09',
      text: 'On contract, I built a custom mining desktop app with React and Electron, and a Node.js backend for processing mining data.',
      highlights: [],
      timeline: false,
    },
    {
      role: 'Data visualization team lead',
      org: 'Seven Bridges',
      orgUrl: 'https://www.sevenbridges.com',
      start: '2014-05',
      end: '2018-02',
      text: 'I led data visualization and javascript development on the platform.',
      highlights: [
        'Built an SVG editor for the DAG graphs used in NGS data analysis, a Node.js registry for tools and graphs, and an AngularJS frontend for the registry.',
        'Built an automated bootstrapping CLI with Node.js and maintained two backend services for genomics data.',
        'Worked on the team designing the Common Workflow Language, a JSON Schema standard for defining NGS analysis graphs.',
      ],
      timeline: true,
      short: { org: 'Seven Bridges', role: 'Data visualization team lead' },
    },
    {
      role: 'Front-end developer',
      org: 'Deploy Inc.',
      orgUrl: 'https://www.deployinc.com',
      start: '2013-05',
      end: '2014-05',
      text: 'Javascript for HTML5 games, responsive components and mobile apps: third-party snippets for serving ads and games, a mobile app for restaurant bookings and payments, and internal build systems.',
      highlights: [],
      timeline: true,
      short: { org: 'Deploy', role: 'Developer' },
    },
    {
      role: 'Web developer',
      org: 'Orange Studio',
      orgUrl: 'http://www.orange.rs',
      start: '2011-04',
      end: '2013-05',
      text: 'I built web apps and WordPress sites, and maintained a dedicated hosting server.',
      highlights: [],
      timeline: true,
      short: { org: 'Orange Studio', role: 'Web developer' },
    },
  ],
  education: [
    {
      when: 'Class of 2011',
      title: 'Faculty of Organizational Sciences',
      text: 'Information systems and technologies.',
    },
    {
      when: '2007 – 2011',
      title: 'First Belgrade Grammar School',
      text: 'Mathematical department, high school diploma.',
    },
  ],
  skills: [
    {
      group: 'Javascript',
      items: [
        'TypeScript',
        'ES6/7',
        'React',
        'Redux',
        'RxJS',
        'D3.js',
        'Vue.js',
        'Angular',
        'Ember',
        'Backbone',
        'PhaserJS',
        'SigmaJS',
        'Raphael',
      ],
    },
    { group: 'Node.js', items: ['Express.js', 'Commander', 'Winston', 'Knex', 'Bookshelf'] },
    { group: 'Databases', items: ['MySQL', 'PostgreSQL', 'MongoDB', 'Redis'] },
    { group: 'Also', items: ['Python', 'PHP', 'Java', 'Git'] },
  ],
  outside: 'Bridge, guitar and gaming.',
} satisfies Cv;
