import {
  addProjectConfiguration,
  formatFiles,
  generateFiles,
  Tree,
} from '@nx/devkit';
import * as path from 'path';
import type { ReactCloudflareAppGeneratorSchema } from './schema';

export async function reactCloudflareAppGenerator(
  tree: Tree,
  options: ReactCloudflareAppGeneratorSchema,
) {
  const appName = options.name;
  const appDir = `apps/${appName}`;
  const description = options.description ?? `${appName} application`;
  const title = appName
    .split('-')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');

  // Deploy-time env-var substitution. PROJECT_NAME and URL are not baked into
  // the generated wrangler.jsonc — they're passed on the wrangler CLI from the
  // shell `.env` so the same wrangler.jsonc works across forks without edits.
  const deployStaging = [
    `npx wrangler deploy -e staging`,
    `--name $PROJECT_NAME-staging-${appName}`,
    `--var PROJECT_NAME:$PROJECT_NAME`,
    `--domains staging.$URL`,
  ].join(' ');

  const deployProduction = [
    `npx wrangler deploy -e production`,
    `--name $PROJECT_NAME-production-${appName}`,
    `--var PROJECT_NAME:$PROJECT_NAME`,
    `--domains $URL`,
  ].join(' ');

  const deployPreview = [
    `npx wrangler deploy -e preview`,
    `--name $PROJECT_NAME-preview-${appName}`,
    `--var PROJECT_NAME:$PROJECT_NAME`,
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
          commands: [
            'npx tsc --noEmit -p tsconfig.app.json',
            'npx tsc --noEmit -p tsconfig.worker.json',
          ],
          parallel: false,
          cwd: '{projectRoot}',
        },
      },
      test: {
        executor: 'nx:run-commands',
        options: { command: 'npx vitest run', cwd: '{projectRoot}' },
      },
      build: {
        executor: 'nx:run-commands',
        options: {
          command: 'npx vite build --mode staging',
          cwd: '{projectRoot}',
        },
        configurations: {
          preview: {
            command: 'CLOUDFLARE_ENV=preview npx vite build --mode staging',
          },
          staging: {
            command: 'CLOUDFLARE_ENV=staging npx vite build --mode staging',
          },
          production: {
            command:
              'CLOUDFLARE_ENV=production npx vite build --mode production',
          },
        },
      },
      dev: {
        executor: 'nx:run-commands',
        dependsOn: ['seed-local-kv'],
        options: { command: 'npx vite', cwd: '{projectRoot}' },
      },
      'seed-local-kv': {
        executor: 'nx:run-commands',
        options: {
          commands: [
            'npx nx run config:resolve -- --environment=development --outFile=files/development.resolved.json',
            'npx wrangler kv key put config --binding CONFIG_KV --local --path=../../config/files/development.resolved.json',
          ],
          parallel: false,
          cwd: '{projectRoot}',
        },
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

export default reactCloudflareAppGenerator;
