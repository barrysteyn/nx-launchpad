// Single source of truth for Conventional Commits rules in this repo.
// Read by @commitlint/cz-commitlint (the local `npm run commit` prompter),
// the `.husky/commit-msg` hook, and `wagoid/commitlint-github-action` in CI.
//
// Technical commits frequently start with acronyms (JSONB, API, AWS, OAuth) that
// the default subject-case rule rejects, so we disable that check.
export default {
  extends: ['@commitlint/config-conventional'],
  rules: {
    'subject-case': [0],
  },
};
