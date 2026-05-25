// Match cz-conventional-changelog's lenient validation: enforce only the
// structural rules (must have a valid type and a non-empty subject); leave
// formatting (case, line length, leading blanks, trailing punctuation) to
// the author. The cz prompt and the GitHub Action both read this file, so
// they stay aligned.
export default {
  extends: ['@commitlint/config-conventional'],
  rules: {
    // Kept (structural):
    //   type-empty   — must have a type
    //   type-enum    — type must be from the conventional list
    //   subject-empty — must have a subject

    // Disabled (formatting):
    'type-case': [0],
    'scope-case': [0],
    'subject-case': [0],
    'subject-full-stop': [0],
    'header-max-length': [0],
    'body-leading-blank': [0],
    'body-max-line-length': [0],
    'footer-leading-blank': [0],
    'footer-max-line-length': [0],
  },
};
