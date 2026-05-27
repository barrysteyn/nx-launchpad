import {
  addProjectConfiguration,
  formatFiles,
  generateFiles,
  Tree,
} from '@nx/devkit';
import * as path from 'path';
import type { AstroCloudflareAppGeneratorSchema } from './schema';

export async function astroCloudflareAppGenerator(
  tree: Tree,
  options: AstroCloudflareAppGeneratorSchema,
) {
  const appName = options.name;
  const appDir = `apps/${appName}`;
  const description = options.description ?? `${appName} application`;
  const title = appName
    .split('-')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');

  // Deploy-time env-var substitution. PROJECT_NAME and URL come from the shell
  // `.env` at deploy time — not baked into wrangler.jsonc — so the same
  // generated file works across forks without edits. Domain options on the
  // generator override the default `staging.$URL` / `$URL` patterns and are
  // taken as literal strings (the shell does not re-evaluate `$URL` inside them).
  const stagingDomain = options.stagingDomain ?? 'staging.$URL';
  const productionDomain = options.productionDomain ?? '$URL';

  const deployStaging = [
    `npx wrangler deploy -e staging`,
    `--name $PROJECT_NAME-staging-${appName}`,
    `--domains ${stagingDomain}`,
  ].join(' ');

  const deployProduction = [
    `npx wrangler deploy -e production`,
    `--name $PROJECT_NAME-production-${appName}`,
    `--domains ${productionDomain}`,
  ].join(' ');

  const deployPreview = [
    `npx wrangler deploy -e preview`,
    `--name $PROJECT_NAME-preview-${appName}`,
  ].join(' ');

  addProjectConfiguration(tree, `apps/${appName}`, {
    name: `apps/${appName}`,
    projectType: 'application',
    root: appDir,
    sourceRoot: `${appDir}/src`,
    metadata: { ci: { profile: 'default' } },
    targets: {
      lint: {
        executor: 'nx:run-commands',
        options: { command: 'npx eslint src', cwd: '{projectRoot}' },
      },
      format: {
        executor: 'nx:run-commands',
        options: { command: 'npx prettier --check src', cwd: '{projectRoot}' },
      },
      typecheck: {
        executor: 'nx:run-commands',
        options: {
          command: 'npx astro check && npx tsc --noEmit',
          cwd: '{projectRoot}',
        },
      },
      test: {
        executor: 'nx:run-commands',
        options: { command: 'npx vitest run', cwd: '{projectRoot}' },
      },
      build: {
        executor: 'nx:run-commands',
        options: { command: 'npx astro build', cwd: '{projectRoot}' },
      },
      dev: {
        executor: 'nx:run-commands',
        options: { command: 'npx astro dev', cwd: '{projectRoot}' },
      },
      deploy: {
        executor: 'nx:run-commands',
        dependsOn: ['build'],
        options: { cwd: '{projectRoot}' },
        configurations: {
          preview: {
            command: [
              `WRANGLER_OUT=$(${deployPreview} 2>&1);`,
              "VERSION_ID=$(echo \"$WRANGLER_OUT\" | grep -m1 'Current Version ID' | awk '{print $NF}');",
              '[ -n "$VERSION_ID" ] || { echo "$WRANGLER_OUT" >&2; echo \'Failed to extract Version ID\' >&2; exit 1; };',
              'SHORT_ID=$(echo "$VERSION_ID" | cut -d\'-\' -f1);',
              "BASE_DOMAIN=$(echo \"$WRANGLER_OUT\" | grep -oE 'https://[a-zA-Z0-9._-]+\\.workers\\.dev' | head -1 | sed 's|https://||');",
              '[ -n "$BASE_DOMAIN" ] || { echo "$WRANGLER_OUT" >&2; echo \'Failed to extract base domain\' >&2; exit 1; };',
              'echo PREVIEW_URL=https://$SHORT_ID-$BASE_DOMAIN',
            ],
          },
          staging: { command: deployStaging },
          production: { command: deployProduction },
        },
      },
      'deploy-dry-run': {
        executor: 'nx:run-commands',
        dependsOn: ['build'],
        options: { cwd: '{projectRoot}' },
        configurations: {
          staging: { command: `${deployStaging} --dry-run` },
          production: { command: `${deployProduction} --dry-run` },
        },
      },
    },
  });

  generateFiles(tree, path.join(__dirname, 'files'), appDir, {
    name: appName,
    title,
    description,
    tmpl: '',
  });

  await formatFiles(tree);
}

export default astroCloudflareAppGenerator;
