import { seedSyntheticDataset, clearSyntheticDataset, getStatsSummary } from '../server/syntheticStore.ts';

function parseArgs(argv: string[]) {
  const args: Record<string, string | boolean> = {};
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token.startsWith('--')) {
      const [rawKey, rawVal] = token.slice(2).split('=');
      if (rawVal !== undefined) {
        args[rawKey] = rawVal;
      } else if (argv[i + 1] && !argv[i + 1].startsWith('--')) {
        args[rawKey] = argv[++i];
      } else {
        args[rawKey] = true;
      }
    }
  }
  return args;
}

const args = parseArgs(process.argv.slice(2));

if (args.clear) {
  const res = clearSyntheticDataset();
  console.log('Cleared synthetic demo dataset safely:', JSON.stringify(res, null, 2));
  process.exit(0);
}

const config = {
  ...(args.donors ? { donorsCount: Number(args.donors) } : {}),
  ...(args.requests ? { requestsCount: Number(args.requests) } : {}),
  ...(args.orgs ? { orgsCount: Number(args.orgs) } : {}),
  ...(args.camps ? { campsCount: Number(args.camps) } : {}),
  ...(args.seed ? { seed: Number(args.seed) } : {}),
};

const result = seedSyntheticDataset(config, {
  force: Boolean(args.force || args.regenerate),
});

console.log(
  JSON.stringify(
    {
      ...result,
      summary: getStatsSummary(),
    },
    null,
    2
  )
);
