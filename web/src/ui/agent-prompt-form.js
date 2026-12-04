// "Agent prompt" tab of the Use-your-own-data dialog: a short form that fills the agent
// prompt (IMPORT-GUIDE.md section 10) and copies it. Labels are EN/JA/RU; the prompt is English.

import { buildAgentPrompt, missingPromptFields, PROMPT_SITES } from '../data/agent-prompt.js';
import { el } from './dom.js';

export const PROMPT_TEXT = {
  en: {
    intro:
      'Let an AI agent that can browse the web (e.g. Claude, ChatGPT or Codex) collect postings and return a CSV in exactly this atlas’s format. Fill in the form, then copy the prompt and paste it into your agent.',
    purpose: 'What is the data for?',
    private: 'Private analysis',
    privateText: [
      'You explore the data yourself, in this atlas, on your own device.',
      'The agent uses public job pages whose robots.txt and terms allow a normal visitor.',
      'It reports which sources blocked it. Keep the file private.',
    ],
    public: 'Publication',
    publicText: [
      'You share or publish the result: a public map, report, article or portfolio.',
      'The agent uses only sources whose terms explicitly allow reuse or republication.',
      'It reports each source’s reuse conditions; you meet them. Publishing aggregates (counts, salary ranges, skill shares) rather than individual postings is usually safer.',
    ],
    stance:
      'Japan Job Atlas never collects job data itself; it only reads the file you load, and that file stays in your browser. The prompt tells your agent to read public pages like a normal visitor, follow robots.txt and terms, pause between requests, never log in, bypass captchas or blocks, apply or message, and leave out recruiters’ personal details.',
    subjectNote: 'Survey: {type} “{subject}” (set above).',
    subjectMissing: 'Set the survey subject above first.',
    sites: 'Job sites to search',
    otherSites: 'Other sites (comma-separated)',
    split: 'How to divide the limit between sites',
    splitEven: 'Evenly',
    splitCustom: 'Custom, e.g. Indeed 100, doda 200',
    period: 'Published',
    periodAny: 'No date filter',
    periodDays: 'In the last … days',
    periodSince: 'Since a date',
    area: 'Work location (blank = all of Japan)',
    areaPlaceholder: 'e.g. Tokyo, Kanagawa',
    max: 'Upper limit on postings',
    depth: 'Depth',
    basic: 'Basic: the columns the atlas parses (sections 2–5)',
    full: 'Full: also judgment columns (more reading for the agent)',
    preview: 'Prompt',
    copy: 'Copy prompt for my AI agent',
    copied: 'Copied. Paste it into your agent, then load the CSV it returns in the Upload tab.',
    copyFailed: 'Could not copy automatically: select the text above and copy it.',
    missing: { purpose: 'choose what the data is for', subject: 'set the survey subject above', sites: 'pick at least one site' },
    missingLead: 'To copy: ',
    keyword: 'keyword',
    occupation: 'occupation',
  },
  ja: {
    intro:
      'Webを閲覧できるAIエージェント（Claude、ChatGPT、Codexなど）に求人を集めてもらい、このアトラスの形式どおりのCSVを作成できます。フォームに入力し、プロンプトをコピーしてエージェントに貼り付けてください。',
    purpose: 'データの用途は？',
    private: '個人での分析',
    privateText: [
      'このアトラスで、自分の端末上で自分だけが見ます。',
      'エージェントは、robots.txtと利用規約が一般の閲覧者に許可している公開求人ページのみを使います。',
      'アクセスを拒否したサイトを報告します。ファイルは非公開にしてください。',
    ],
    public: '公開',
    publicText: [
      '結果を共有・公開します（公開地図、レポート、記事、ポートフォリオなど）。',
      'エージェントは、利用規約で再利用・転載が明示的に許可されたサイトのみを使います。',
      '各サイトの再利用条件を報告します。条件を守るのはあなたです。個々の求人ではなく集計（件数、給与帯、スキルの割合）を公開する方が一般に安全です。',
    ],
    stance:
      'Japan Job Atlasは自ら求人データを収集しません。読み込んだファイルを表示するだけで、そのファイルはブラウザ内に留まります。プロンプトはエージェントに、一般の閲覧者として公開ページのみを読み、robots.txtと利用規約に従い、間隔を空けてアクセスし、ログイン・CAPTCHAやブロックの回避・応募・メッセージ送信をせず、採用担当者の個人情報を含めないよう指示します。',
    subjectNote: '調査：{type}「{subject}」（上で設定）',
    subjectMissing: '先に上で調査対象を設定してください。',
    sites: '検索する求人サイト',
    otherSites: 'その他のサイト（カンマ区切り）',
    split: 'サイトごとの件数配分',
    splitEven: '均等',
    splitCustom: '指定する（例：Indeed 100, doda 200）',
    period: '掲載時期',
    periodAny: '指定なし',
    periodDays: '過去 … 日以内',
    periodSince: '指定日以降',
    area: '勤務地（空欄＝日本全国）',
    areaPlaceholder: '例：東京都、神奈川県',
    max: '求人件数の上限',
    depth: '収集する項目',
    basic: '基本：アトラスが解析する列（2〜5章）',
    full: '詳細：判断の列も含める（エージェントの作業が増えます）',
    preview: 'プロンプト',
    copy: 'AIエージェント用のプロンプトをコピー',
    copied: 'コピーしました。エージェントに貼り付け、返ってきたCSVを「読み込み」タブで読み込んでください。',
    copyFailed: '自動でコピーできませんでした。上のテキストを選択してコピーしてください。',
    missing: { purpose: 'データの用途を選ぶ', subject: '上で調査対象を設定する', sites: 'サイトを1つ以上選ぶ' },
    missingLead: 'コピーするには：',
    keyword: 'キーワード',
    occupation: '職種',
  },
  ru: {
    intro:
      'Поручите ИИ-агенту с доступом к вебу (например, Claude, ChatGPT или Codex) собрать вакансии и вернуть CSV точно в формате этого атласа. Заполните форму, скопируйте промпт и вставьте его агенту. Сам промпт — на английском.',
    purpose: 'Для чего данные?',
    private: 'Личный анализ',
    privateText: [
      'Вы изучаете данные сами, в этом атласе, на своём устройстве.',
      'Агент использует публичные страницы вакансий, которые robots.txt и условия сайта разрешают обычному посетителю.',
      'Он сообщит, какие источники его заблокировали. Храните файл у себя.',
    ],
    public: 'Публикация',
    publicText: [
      'Вы делитесь результатом или публикуете его: публичная карта, отчёт, статья или портфолио.',
      'Агент использует только источники, условия которых явно разрешают повторное использование или публикацию.',
      'Он сообщит условия каждого источника; выполнять их — ваша задача. Публиковать сводные данные (число вакансий, диапазоны зарплат, доли навыков), а не отдельные вакансии, обычно безопаснее.',
    ],
    stance:
      'Japan Job Atlas сам не собирает данные о вакансиях: он только читает загруженный вами файл, и этот файл остаётся в вашем браузере. Промпт велит агенту читать публичные страницы как обычный посетитель, соблюдать robots.txt и условия сайтов, делать паузы между запросами, никогда не входить в аккаунты, не обходить капчи и блокировки, не откликаться и не писать сообщений, а также не включать личные данные рекрутеров.',
    subjectNote: 'Тема: {type} «{subject}» (задана выше).',
    subjectMissing: 'Сначала задайте тему выше.',
    sites: 'Сайты для поиска',
    otherSites: 'Другие сайты (через запятую)',
    split: 'Как распределить лимит между сайтами',
    splitEven: 'Поровну',
    splitCustom: 'Вручную, например Indeed 100, doda 200',
    period: 'Опубликованы',
    periodAny: 'Без ограничения по дате',
    periodDays: 'За последние … дней',
    periodSince: 'Начиная с даты',
    area: 'Место работы (пусто = вся Япония)',
    areaPlaceholder: 'например, Tokyo, Kanagawa',
    max: 'Максимум вакансий',
    depth: 'Глубина',
    basic: 'Базовая: столбцы, которые разбирает атлас (разделы 2–5)',
    full: 'Полная: также экспертные столбцы (агенту придётся читать больше)',
    preview: 'Промпт',
    copy: 'Скопировать промпт для ИИ-агента',
    copied: 'Скопировано. Вставьте промпт агенту, затем загрузите полученный CSV на вкладке «Загрузка».',
    copyFailed: 'Не удалось скопировать автоматически: выделите текст выше и скопируйте его.',
    missing: { purpose: 'выберите, для чего данные', subject: 'задайте тему выше', sites: 'выберите хотя бы один сайт' },
    missingLead: 'Чтобы скопировать: ',
    keyword: 'ключевое слово',
    occupation: 'профессия',
  },
};

/**
 * Mount the form. `getSubject()` returns { type, label } from the dialog's shared survey question.
 * Returns { render(lang) } so the form can be redrawn on language change without losing input.
 */
export function createAgentPromptForm(root, getSubject) {
  const form = {
    purpose: null,
    sites: new Set(),
    otherSites: '',
    splitMode: 'even',
    split: '',
    periodMode: 'any',
    days: 30,
    since: '',
    area: '',
    max: 300,
    depth: 'basic',
  };
  let lang = 'en';
  let previewEl;
  let copyBtn;
  let statusEl;

  const options = () => {
    const subject = getSubject();
    return {
      purpose: form.purpose,
      subjectType: subject.type,
      subject: subject.label,
      sites: [
        ...form.sites,
        ...form.otherSites
          .split(/[,、]/)
          .map((s) => s.trim())
          .filter(Boolean),
      ],
      split: form.splitMode === 'custom' ? form.split : '',
      period: { mode: form.periodMode, days: form.days, since: form.since },
      area: form.area,
      maxPostings: form.max,
      depth: form.depth,
    };
  };

  const refresh = () => {
    if (!previewEl) return;
    const T = PROMPT_TEXT[lang];
    const opts = options();
    previewEl.value = buildAgentPrompt(opts);
    const missing = missingPromptFields(opts);
    copyBtn.disabled = missing.length > 0;
    statusEl.textContent = missing.length ? T.missingLead + missing.map((m) => T.missing[m]).join(' · ') : '';
    const subjectLine = root.querySelector('.prompt-subject');
    if (subjectLine) {
      subjectLine.textContent = opts.subject
        ? T.subjectNote.replace('{type}', T[opts.subjectType] || opts.subjectType).replace('{subject}', opts.subject)
        : T.subjectMissing;
    }
  };

  const radio = (name, value, label, checked, onChange) =>
    el('label', { class: 'choice' }, [
      el('input', { type: 'radio', name, value, ...(checked ? { checked: '' } : {}), onchange: onChange }),
      ' ',
      label,
    ]);

  const render = (nextLang = lang) => {
    lang = nextLang;
    const T = PROMPT_TEXT[lang];

    const purposeCard = (value, title, lines) =>
      el('label', { class: `purpose-card${form.purpose === value ? ' is-selected' : ''}` }, [
        el('input', {
          type: 'radio',
          name: 'prompt-purpose',
          value,
          ...(form.purpose === value ? { checked: '' } : {}),
          onchange: () => {
            form.purpose = value;
            for (const card of root.querySelectorAll('.purpose-card')) {
              card.classList.toggle('is-selected', card.querySelector('input').checked);
            }
            refresh();
          },
        }),
        el('strong', { text: title }),
        el('ul', {}, lines.map((line) => el('li', { text: line }))),
      ]);

    previewEl = el('textarea', { id: 'prompt-preview', readonly: '', rows: '12', spellcheck: 'false', 'aria-label': T.preview });
    statusEl = el('p', { class: 'muted prompt-status', role: 'status' });
    copyBtn = el('button', {
      type: 'button',
      class: 'primary',
      text: T.copy,
      onclick: async () => {
        refresh();
        try {
          await navigator.clipboard.writeText(previewEl.value);
          statusEl.textContent = T.copied;
        } catch {
          previewEl.focus();
          previewEl.select();
          statusEl.textContent = T.copyFailed;
        }
      },
    });

    // The intro sits above the dataset-subject block (#prompt-intro in the page); without it, in the form.
    const introEl = root.ownerDocument?.getElementById('prompt-intro');
    if (introEl) introEl.textContent = T.intro;
    root.replaceChildren(
      ...(introEl ? [] : [el('p', { text: T.intro })]),
      el('fieldset', { class: 'prompt-purpose' }, [
        el('legend', { text: T.purpose }),
        el('div', { class: 'purpose-cards' }, [
          purposeCard('private', T.private, T.privateText),
          purposeCard('public', T.public, T.publicText),
        ]),
        el('p', { class: 'muted prompt-stance', text: T.stance }),
      ]),
      el('p', { class: 'prompt-subject' }),
      el('fieldset', {}, [
        el('legend', { text: T.sites }),
        el(
          'div',
          { class: 'site-chips' },
          PROMPT_SITES.map((site) =>
            el('label', { class: 'chip' }, [
              el('input', {
                type: 'checkbox',
                value: site,
                ...(form.sites.has(site) ? { checked: '' } : {}),
                onchange: (e) => {
                  if (e.target.checked) form.sites.add(site);
                  else form.sites.delete(site);
                  refresh();
                },
              }),
              ' ',
              site,
            ])
          )
        ),
        el('label', { class: 'field' }, [
          el('span', { text: T.otherSites }),
          el('input', {
            type: 'text',
            value: form.otherSites,
            oninput: (e) => {
              form.otherSites = e.target.value;
              refresh();
            },
          }),
        ]),
      ]),
      el('fieldset', {}, [
        el('legend', { text: T.split }),
        radio('prompt-split', 'even', T.splitEven, form.splitMode === 'even', () => {
          form.splitMode = 'even';
          refresh();
        }),
        radio('prompt-split', 'custom', T.splitCustom, form.splitMode === 'custom', () => {
          form.splitMode = 'custom';
          refresh();
        }),
        el('input', {
          type: 'text',
          'aria-label': T.splitCustom,
          value: form.split,
          oninput: (e) => {
            form.split = e.target.value;
            form.splitMode = 'custom';
            root.querySelector('input[name="prompt-split"][value="custom"]').checked = true;
            refresh();
          },
        }),
      ]),
      el('fieldset', {}, [
        el('legend', { text: T.period }),
        radio('prompt-period', 'any', T.periodAny, form.periodMode === 'any', () => {
          form.periodMode = 'any';
          refresh();
        }),
        el('div', { class: 'inline-field' }, [
          radio('prompt-period', 'days', T.periodDays, form.periodMode === 'days', () => {
            form.periodMode = 'days';
            refresh();
          }),
          el('input', {
            type: 'number',
            min: '1',
            max: '3650',
            value: String(form.days),
            'aria-label': T.periodDays,
            oninput: (e) => {
              form.days = e.target.value;
              form.periodMode = 'days';
              root.querySelector('input[name="prompt-period"][value="days"]').checked = true;
              refresh();
            },
          }),
        ]),
        el('div', { class: 'inline-field' }, [
          radio('prompt-period', 'since', T.periodSince, form.periodMode === 'since', () => {
            form.periodMode = 'since';
            refresh();
          }),
          el('input', {
            type: 'date',
            value: form.since,
            'aria-label': T.periodSince,
            oninput: (e) => {
              form.since = e.target.value;
              form.periodMode = 'since';
              root.querySelector('input[name="prompt-period"][value="since"]').checked = true;
              refresh();
            },
          }),
        ]),
      ]),
      el('label', { class: 'field' }, [
        el('span', { text: T.area }),
        el('input', {
          type: 'text',
          value: form.area,
          placeholder: T.areaPlaceholder,
          oninput: (e) => {
            form.area = e.target.value;
            refresh();
          },
        }),
      ]),
      el('label', { class: 'field' }, [
        el('span', { text: T.max }),
        el('input', {
          type: 'number',
          min: '1',
          max: '10000',
          value: String(form.max),
          oninput: (e) => {
            form.max = e.target.value;
            refresh();
          },
        }),
      ]),
      el('fieldset', {}, [
        el('legend', { text: T.depth }),
        radio('prompt-depth', 'basic', T.basic, form.depth === 'basic', () => {
          form.depth = 'basic';
          refresh();
        }),
        radio('prompt-depth', 'full', T.full, form.depth === 'full', () => {
          form.depth = 'full';
          refresh();
        }),
      ]),
      el('h3', { text: T.preview }),
      previewEl,
      el('div', { class: 'prompt-actions' }, [copyBtn]),
      statusEl
    );
    refresh();
  };

  return { render, refresh };
}
