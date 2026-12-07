export interface SocialLink {
  label: string;
  url: string;
}

/** The nav section a page belongs to. */
export type Section = 'home' | 'cv' | 'blog' | 'experiments';

export const site = {
  name: 'Filip Jelic',
  url: 'https://filipjelic.com',
  description:
    'Software engineer at heart, engineering manager by trade, and never far from a good data visualization.',
  email: 'jelic.filip@gmail.com',
  social: {
    github: { label: 'GitHub', url: 'https://github.com/flipio' },
    linkedin: { label: 'LinkedIn', url: 'https://www.linkedin.com/in/filip-jelic-ff' },
    twitter: { label: 'Twitter', url: 'https://twitter.com/flipioo' },
  },
  home: {
    lead: 'Software engineer at heart, engineering manager by trade, and never far from a good data visualization. At Everseen I build new products and lead the teams behind them, as we make an AI platform for retail.',
    before: 'Sysdig, Seven Bridges',
    focus: 'Software engineering, data visualization, leading teams',
  },
  blog: {
    lead: 'Notes on javascript, typescript and node.',
  },
  experiments: {
    lead: 'Small things I build to try an idea out. The source for each one is on GitHub.',
  },
} satisfies {
  name: string;
  url: string;
  description: string;
  email: string;
  social: Record<'github' | 'linkedin' | 'twitter', SocialLink>;
  home: { lead: string; before: string; focus: string };
  blog: { lead: string };
  experiments: { lead: string };
};

export const mailto = `mailto:${site.email}`;
