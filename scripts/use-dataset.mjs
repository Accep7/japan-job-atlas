// Choose which dataset from datasets/ the app opens with on this computer.
//   node scripts/use-dataset.mjs powerbi   Power BI survey (local only)
//   node scripts/use-dataset.mjs sales     営業 / sales survey (local only)
//   node scripts/use-dataset.mjs demo      the synthetic sales demo (what public clones show)
// It copies the CSV into web/data/local/ (git-ignored) with a meta.json, because the app can only
// read files under web/. "demo" removes web/data/local/, so the app falls back to web/data/demo-sales.csv.
import fs from 'node:fs';
import path from 'node:path';

const DATASETS = {
  powerbi: {
    file: 'powerbi.csv',
    meta: {
      date: '2026-11-26',
      subject: { type: 'keyword', label: { en: 'Power BI', ja: 'Power BI', ru: 'Power BI' } },
      title: {
        en: '{subject} job postings in Japan, Nov 2026',
        ja: '日本の{subject}求人・2026年11月',
        ru: 'Вакансии в Японии: {subject}, ноябрь 2026',
      },
    },
  },
  sales: {
    file: 'sales.csv',
    meta: {
      date: '2026-11-27',
      subject: { type: 'occupation', label: { en: 'Sales', ja: '営業', ru: 'Продажи' } },
      title: {
        en: '{subject} job postings in Japan, Nov 2026',
        ja: '日本の{subject}求人・2026年11月',
        ru: 'Вакансии в Японии: {subject}, ноябрь 2026',
      },
    },
  },
  demo: null,
};

const name = process.argv[2];
if (!(name in DATASETS)) {
  console.error(`Usage: node scripts/use-dataset.mjs ${Object.keys(DATASETS).join('|')}`);
  process.exit(1);
}

const localDir = path.join('web', 'data', 'local');
fs.rmSync(localDir, { recursive: true, force: true });

const dataset = DATASETS[name];
if (!dataset) {
  console.log('The app now opens with the synthetic demo (web/data/demo-sales.csv).');
} else {
  const source = path.join('datasets', dataset.file);
  if (!fs.existsSync(source)) {
    console.error(`${source} is missing. Real datasets are local only and are not in a fresh clone.`);
    process.exit(1);
  }
  fs.mkdirSync(localDir, { recursive: true });
  fs.copyFileSync(source, path.join(localDir, dataset.file));
  const meta = { ...dataset.meta, dataset_url: `data/local/${dataset.file}` };
  fs.writeFileSync(path.join(localDir, 'meta.json'), JSON.stringify(meta, null, 2) + '\n');
  console.log(`The app now opens with ${source} (copied to ${localDir}).`);
}
