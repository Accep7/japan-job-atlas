// "Agent prompt" tab of the Use-your-own-data dialog: a short form that fills the agent
// prompt (IMPORT-GUIDE.md section 10) and copies it. Labels are EN/JA/RU; the prompt is English.

import { buildAgentPrompt, missingPromptFields, PROMPT_SITES } from '../data/agent-prompt.js';
import { el } from './dom.js';

export const PROMPT_TEXT = {
  en: {
    intro:
      'Let an AI agent that can browse the web (e.g. Claude, ChatGPT or Codex) collect job openings and return a CSV in exactly this atlas’s format. Fill in the form, then copy the prompt and paste it into your agent. The prompt itself is in English, which agents follow best.',
    agentMode: "Use an agent that can browse live web pages and keep working for a long time: ChatGPT in Agent mode, Claude with web browsing (Claude in Chrome or Claude Code), or Codex. A normal chat with web search reads only a few cached pages and usually returns a handful of postings.",
    usageBase: "Time and usage: in our tests, 300 postings took about 1.5 hours and used up roughly a whole 5-hour usage limit.",
    usageFor: "For {n} postings, expect about {time} and {limits}.",
    usageMinutes: "{n} minutes",
    usageHours: "{n} hours",
    usageOneLimit: "most of one 5-hour usage limit",
    usageLimits: "about {n} 5-hour usage limits",
    modelsTitle: "Which model and effort (names change often: pick the closest tier):",
    models: [
      "Most surveys: Claude Sonnet at medium effort. Comparable: ChatGPT in Agent mode, Codex at medium reasoning, or Gemini Pro with auto browse in Chrome.",
      "Full depth with a narrow role or tricky sites: Claude Opus. Comparable: the strongest model you can pick in ChatGPT or Codex (High or Pro), or Gemini's top Pro model.",
      "Large keyword surveys at Basic depth on simple sites: Claude Haiku, or a fast model such as Gemini Flash. Check a sample of 20–30 postings first.",
      "Higher effort or thinking settings rarely improve the browsing itself; raise them only if the judgment columns look sloppy.",
      "For big runs, start with a 20–30 posting pilot, then split the sites across 2–3 parallel sessions and load the files one after another.",
    ],
    exclude: "Leave out (optional)",
    excludeHelp: "Roles, specializations or industries to skip, in your own words, e.g. “system engineers in robotics or hardware, pachinko industry”. Left blank, the prompt does not change.",
    purpose: 'What is the data for?',
    private: 'Private analysis',
    privateText: [
      'You explore the data yourself, in this atlas, on your own device.',
      'The agent browses public job pages like a person looking for a job, one page at a time, at a calm pace.',
      'It reports which sources blocked it. Keep the file private.',
    ],
    public: 'Publication',
    publicText: [
      'You share or publish the result: a public map, report, article or portfolio.',
      'The agent uses only sources whose terms explicitly allow reuse or republication.',
      'It reports each source’s reuse conditions; you meet them. Publishing aggregates (counts, salary ranges, skill shares) rather than individual postings is usually safer.',
    ],
    stance:
      'Japan Job Atlas never collects job data itself; it only reads the file you load, and that file stays in your browser. The prompt tells your agent to browse public pages like a person looking for a job, one page at a time with pauses, pause and ask you when a site shows a captcha or human check, never log in, bypass captchas or blocks, apply or message, and leave out recruiters’ personal details.',
    sites: 'Job sites to search',
    otherSites: 'Other sites (comma-separated)',
    split: 'How to divide the limit between sites',
    splitEven: 'Evenly',
    splitCustom: "Custom: a number for each site",
    splitError: "Give each site a whole number (at least one above 0); the total can’t exceed the upper limit.",
    splitTotal: "Total: {n} of {max}",
    periodError: "Enter a whole number of days from 1 to 3,650, or pick a date that isn’t in the future.",
    selectAll: "Select all",
    clearAll: "Clear all",
    relocationTitle: "Seekers outside Japan",
    relocation: "Also look for explicit relocation support",
    relocationHelp: "Adds a relocation_support column: visa sponsorship or relocation help offered (Yes), explicitly not offered (No), or not mentioned. The atlas then has a Relocation support filter.",
    period: 'Published',
    periodAny: 'No date filter',
    periodDays: 'In the last … days',
    periodSince: 'Since a date',
    area: 'Work location (blank = all of Japan)',
    areaPlaceholder: 'e.g. Tokyo, Kanagawa',
    max: 'Upper limit on postings',
    required: "* Required. The prompt and the copy button appear once every required field is filled.",
    sitesNote: "At least one site.",
    maxNote: "Whole number from 1 to 10,000.",
    depth: 'Depth',
    basic: 'Basic: the columns the atlas parses (sections 2–5)',
    full: 'Full: also judgment columns (more reading for the agent)',
    preview: 'Prompt',
    copy: 'Copy prompt for my AI agent',
    copied: 'Copied. Paste it into your agent, then load the CSV it returns in the Upload tab.',
    copyFailed: 'Could not copy automatically: select the text above and copy it.',
  },
  ja: {
    intro:
      'Webを閲覧できるAIエージェント（Claude、ChatGPT、Codexなど）に求人を集めてもらい、このアトラスの形式どおりのCSVを作成できます。フォームに入力し、プロンプトをコピーしてエージェントに貼り付けてください。プロンプト自体は、エージェントが最も正確に従える英語です。',
    agentMode: "ライブのWebページを閲覧し、長時間作業を続けられるエージェントを使ってください：ChatGPTのエージェントモード、Web閲覧が使えるClaude（Claude in ChromeやClaude Code）、Codexなど。Web検索付きの通常のチャットはキャッシュされた数ページしか読めず、求人は数件しか集まらないことが多いです。",
    usageBase: "時間と使用量の目安：テストでは300件に約1.5時間かかり、5時間の使用上限をほぼ使い切りました。",
    usageFor: "{n}件なら、約{time}、{limits}が目安です。",
    usageMinutes: "{n}分",
    usageHours: "{n}時間",
    usageOneLimit: "5時間の使用上限の大部分",
    usageLimits: "5時間の使用上限の約{n}回分",
    modelsTitle: "モデルと推論量の目安（名称はよく変わるので、近いクラスを選んでください）：",
    models: [
      "多くの調査：Claude Sonnet（推論量：中）。同等：ChatGPTのエージェントモード、Codex（推論：中）、ChromeのGemini（Pro、自動ブラウジング）。",
      "詳細の深さで職種が狭い、またはサイトが扱いにくい場合：Claude Opus。同等：ChatGPTやCodexで選べる最も強いモデル（High/Pro）、Geminiの最上位Proモデル。",
      "シンプルなサイトでの大規模なキーワード調査（基本の深さ）：Claude Haiku、またはGemini Flashなどの高速モデル。まず20〜30件のサンプルを確認してください。",
      "推論量や思考の設定を上げても、閲覧そのものはあまり良くなりません。判断列が雑なときだけ上げてください。",
      "大規模な実行では、まず20〜30件で試し、サイトを2〜3の並行セッションに分けて、ファイルを順に読み込んでください。",
    ],
    exclude: "除外する条件（任意）",
    excludeHelp: "除外したい職種・専門分野・業界を自由に記入してください。例：「ロボット・ハードウェア系のシステムエンジニア、パチンコ業界」。空欄なら指示文は変わりません。",
    purpose: 'データの用途は？',
    private: '個人での分析',
    privateText: [
      'このアトラスで、自分の端末上で自分だけが見ます。',
      'エージェントは、求職者と同じように公開求人ページを1ページずつゆっくり閲覧します。',
      'アクセスを拒否したサイトを報告します。ファイルは非公開にしてください。',
    ],
    public: '公開',
    publicText: [
      '結果を共有・公開します（公開地図、レポート、記事、ポートフォリオなど）。',
      'エージェントは、利用規約で再利用・転載が明示的に許可されたサイトのみを使います。',
      '各サイトの再利用条件を報告します。条件を守るのはあなたです。個々の求人ではなく集計（件数、給与帯、スキルの割合）を公開する方が一般に安全です。',
    ],
    stance:
      'Japan Job Atlasは自ら求人データを収集しません。読み込んだファイルを表示するだけで、そのファイルはブラウザ内に留まります。プロンプトはエージェントに、求職者と同じように公開ページを1ページずつ間隔を空けて閲覧し、CAPTCHAや人間確認が表示されたら作業を止めてあなたに確認を求め、ログイン・CAPTCHAやブロックの回避・応募・メッセージ送信をせず、採用担当者の個人情報を含めないよう指示します。',
    sites: '検索する求人サイト',
    otherSites: 'その他のサイト（カンマ区切り）',
    split: 'サイトごとの件数配分',
    splitEven: '均等',
    splitCustom: "指定する：サイトごとの件数",
    splitError: "各サイトに整数を入力してください（1つ以上は1以上）。合計は上限を超えられません。",
    splitTotal: "合計：{n} / {max}",
    periodError: "1〜3,650の整数の日数を入力するか、未来ではない日付を選んでください。",
    selectAll: "すべて選択",
    clearAll: "すべて解除",
    relocationTitle: "日本国外の求職者",
    relocation: "移住サポートの明記も確認する",
    relocationHelp: "relocation_support列を追加します：ビザサポートや移住支援あり（Yes）、明確になし（No）、記載なし。アトラスに「移住サポート」フィルターが加わります。",
    period: '掲載時期',
    periodAny: '指定なし',
    periodDays: '過去 … 日以内',
    periodSince: '指定日以降',
    area: '勤務地（空欄＝日本全国）',
    areaPlaceholder: '例：東京都、神奈川県',
    max: '求人件数の上限',
    required: "＊は必須です。必須項目をすべて入力すると、プロンプトとコピーボタンが表示されます。",
    sitesNote: "1つ以上選んでください。",
    maxNote: "1〜10,000の整数。",
    depth: '収集する項目',
    basic: '基本：アトラスが解析する列（2〜5章）',
    full: '詳細：判断の列も含める（エージェントの作業が増えます）',
    preview: 'プロンプト',
    copy: 'AIエージェント用のプロンプトをコピー',
    copied: 'コピーしました。エージェントに貼り付け、返ってきたCSVを「読み込み」タブで読み込んでください。',
    copyFailed: '自動でコピーできませんでした。上のテキストを選択してコピーしてください。',
  },
  ru: {
    intro:
      'Поручите ИИ-агенту с доступом к вебу (например, Claude, ChatGPT или Codex) собрать вакансии и вернуть CSV точно в формате этого атласа. Заполните форму, скопируйте промпт и вставьте его агенту. Сам промпт — на английском.',
    agentMode: "Используйте агента, который умеет открывать живые веб-страницы и работать долго: ChatGPT в режиме агента, Claude с доступом к браузеру (Claude in Chrome или Claude Code) или Codex. Обычный чат с веб-поиском читает лишь несколько кешированных страниц и обычно находит всего несколько вакансий.",
    usageBase: "Время и лимиты: в наших тестах 300 вакансий заняли около 1,5 часа и почти весь 5-часовой лимит использования.",
    usageFor: "Для {n} вакансий ожидайте примерно {time} и {limits}.",
    usageMinutes: "{n} мин",
    usageHours: "{n} ч",
    usageOneLimit: "большую часть одного 5-часового лимита",
    usageLimits: "около {n} 5-часовых лимитов",
    modelsTitle: "Какую модель и усилие выбрать (названия часто меняются — берите ближайший класс):",
    models: [
      "Большинство обзоров: Claude Sonnet со средним усилием. Аналоги: ChatGPT в режиме агента, Codex со средним уровнем рассуждений или Gemini Pro с автобраузингом в Chrome.",
      "Полная глубина с узкой профессией или сложными сайтами: Claude Opus. Аналоги: самая сильная модель, доступная в ChatGPT или Codex (High или Pro), или старшая модель Gemini Pro.",
      "Большие обзоры по ключевым словам с базовой глубиной на простых сайтах: Claude Haiku или быстрая модель вроде Gemini Flash. Сначала проверьте выборку из 20–30 вакансий.",
      "Повышенное усилие или «размышление» почти не улучшают сам просмотр сайтов; повышайте их, только если столбцы-оценки выглядят небрежно.",
      "Для больших прогонов начните с пробы на 20–30 вакансий, затем разделите сайты на 2–3 параллельные сессии и загружайте файлы по очереди.",
    ],
    exclude: "Исключить (необязательно)",
    excludeHelp: "Должности, специализации или отрасли, которые нужно пропустить, своими словами, например «системные инженеры в робототехнике или железе, индустрия патинко». Если оставить пустым, промпт не меняется.",
    purpose: 'Для чего данные?',
    private: 'Личный анализ',
    privateText: [
      'Вы изучаете данные сами, в этом атласе, на своём устройстве.',
      'Агент спокойно просматривает публичные страницы вакансий, как обычный соискатель, по одной странице.',
      'Он сообщит, какие источники его заблокировали. Храните файл у себя.',
    ],
    public: 'Публикация',
    publicText: [
      'Вы делитесь результатом или публикуете его: публичная карта, отчёт, статья или портфолио.',
      'Агент использует только источники, условия которых явно разрешают повторное использование или публикацию.',
      'Он сообщит условия каждого источника; выполнять их — ваша задача. Публиковать сводные данные (число вакансий, диапазоны зарплат, доли навыков), а не отдельные вакансии, обычно безопаснее.',
    ],
    stance:
      'Japan Job Atlas сам не собирает данные о вакансиях: он только читает загруженный вами файл, и этот файл остаётся в вашем браузере. Промпт велит агенту просматривать публичные страницы как обычный соискатель, по одной странице с паузами, останавливаться и спрашивать вас, если сайт показывает капчу или проверку на человека, никогда не входить в аккаунты, не обходить капчи и блокировки, не откликаться и не писать сообщений, а также не включать личные данные рекрутеров.',
    sites: 'Сайты для поиска',
    otherSites: 'Другие сайты (через запятую)',
    split: 'Как распределить лимит между сайтами',
    splitEven: 'Поровну',
    splitCustom: "Вручную: число для каждого сайта",
    splitError: "Укажите для каждого сайта целое число (хотя бы одно больше 0); сумма не может превышать максимум.",
    splitTotal: "Итого: {n} из {max}",
    periodError: "Введите целое число дней от 1 до 3 650 или выберите дату не из будущего.",
    selectAll: "Выбрать все",
    clearAll: "Снять все",
    relocationTitle: "Соискатели за пределами Японии",
    relocation: "Также искать явную поддержку переезда",
    relocationHelp: "Добавляет столбец relocation_support: визовая поддержка или помощь с переездом есть (Yes), явно нет (No) или не упомянута. В атласе появится фильтр «Поддержка переезда».",
    period: 'Опубликованы',
    periodAny: 'Без ограничения по дате',
    periodDays: 'За последние … дней',
    periodSince: 'Начиная с даты',
    area: 'Место работы (пусто = вся Япония)',
    areaPlaceholder: 'например, Tokyo, Kanagawa',
    max: 'Максимум вакансий',
    required: "* — обязательные поля. Промпт и кнопка копирования появятся, когда все они будут заполнены.",
    sitesNote: "Хотя бы один сайт.",
    maxNote: "Целое число от 1 до 10 000.",
    depth: 'Глубина',
    basic: 'Базовая: столбцы, которые разбирает атлас (разделы 2–5)',
    full: 'Полная: также экспертные столбцы (агенту придётся читать больше)',
    preview: 'Промпт',
    copy: 'Скопировать промпт для ИИ-агента',
    copied: 'Скопировано. Вставьте промпт агенту, затем загрузите полученный CSV на вкладке «Загрузка».',
    copyFailed: 'Не удалось скопировать автоматически: выделите текст выше и скопируйте его.',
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
    max: '300',
    depth: 'basic',
    splitCounts: new Map(),
    relocation: false,
    exclude: '',
  };
  let lang = 'en';
  let usageEl;
  let previewEl;
  let copyBtn;
  let statusEl;
  let outputEl;

  const selectedSites = () => [
    ...form.sites,
    ...form.otherSites
      .split(/[,、]/)
      .map((s) => s.trim())
      .filter(Boolean),
  ];

  const options = () => {
    const subject = getSubject();
    const sites = selectedSites();
    return {
      purpose: form.purpose,
      subjectType: subject.type,
      subject: subject.label,
      sites,
      // Custom split: one number per selected site, in the order they are listed.
      ...(form.splitMode === 'custom' ? { splitCounts: sites.map((site) => [site, form.splitCounts.get(site) ?? '']) } : {}),
      period: { mode: form.periodMode, days: form.days, since: form.since },
      area: form.area,
      maxPostings: form.max,
      depth: form.depth,
      relocation: form.relocation,
      exclude: form.exclude,
    };
  };

  // Rough time and usage for the typed limit, from our runs: ~1.5 h and about one 5-hour usage limit per 300 postings.
  const usageEstimate = () => {
    const T = T_();
    const n = Number(form.max);
    if (!Number.isInteger(n) || n < 1 || n === 300) return T.usageBase;
    const hours = (n / 300) * 1.5;
    const time =
      hours < 1
        ? T.usageMinutes.replace('{n}', String(Math.max(5, Math.round((hours * 60) / 5) * 5)))
        : T.usageHours.replace('{n}', (Math.round(hours * 2) / 2).toLocaleString(lang === 'ru' ? 'ru' : lang));
    const windows = n / 300;
    const limits = windows <= 1 ? T.usageOneLimit : T.usageLimits.replace('{n}', String(Math.ceil(windows)));
    const count = n.toLocaleString(lang === 'ru' ? 'ru' : lang);
    return `${T.usageBase} ${T.usageFor.replace('{n}', count).replace('{time}', time).replace('{limits}', limits)}`;
  };

  // The prompt and the copy button appear only once every required field is filled.
  let periodErrorEl;
  let splitErrorEl;
  let splitRowsEl;
  let selectAllBtn;
  const T_ = () => PROMPT_TEXT[lang];

  // One number box per selected site while "Custom" is chosen.
  const drawSplitRows = () => {
    if (!splitRowsEl) return;
    const sites = selectedSites();
    splitRowsEl.hidden = form.splitMode !== 'custom';
    splitRowsEl.replaceChildren(
      ...sites.map((site) =>
        el('label', { class: 'split-row' }, [
          el('span', { text: site }),
          el('input', {
            type: 'text',
            inputmode: 'numeric',
            pattern: '[0-9]*',
            maxlength: '5',
            value: form.splitCounts.get(site) ?? '',
            'aria-label': `${T_().splitCustom}: ${site}`,
            oninput: (e) => {
              const digits = e.target.value.replace(/\D/g, '');
              if (digits !== e.target.value) e.target.value = digits;
              form.splitCounts.set(site, digits);
              refresh();
            },
          }),
        ])
      ),
      el('p', { class: 'muted split-total' })
    );
  };

  const refresh = () => {
    if (!previewEl) return;
    const opts = options();
    const missing = missingPromptFields(opts);
    const complete = missing.length === 0;
    if (periodErrorEl) periodErrorEl.textContent = missing.includes('period') ? T_().periodError : '';
    if (splitErrorEl) splitErrorEl.textContent = missing.includes('split') ? T_().splitError : '';
    const totalEl = splitRowsEl?.querySelector('.split-total');
    if (totalEl) {
      const total = (opts.splitCounts || []).reduce((s, [, n]) => s + (Number(n) || 0), 0);
      totalEl.textContent = T_().splitTotal.replace('{n}', total).replace('{max}', opts.maxPostings || '—');
    }
    if (selectAllBtn) selectAllBtn.textContent = PROMPT_SITES.every((site) => form.sites.has(site)) ? T_().clearAll : T_().selectAll;
    if (usageEl) usageEl.textContent = usageEstimate();
    previewEl.value = complete ? buildAgentPrompt(opts) : '';
    copyBtn.disabled = !complete;
    outputEl.hidden = !complete;
    if (!complete) statusEl.textContent = '';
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

    // The intro and the required-field note sit above the dataset-subject block (#prompt-intro and
    // #prompt-required in the page); without them, in the form.
    const doc = root.ownerDocument;
    const introEl = doc?.getElementById('prompt-intro');
    const requiredEl = doc?.getElementById('prompt-required');
    const agentEl = doc?.getElementById('prompt-agent-mode');
    if (introEl) introEl.textContent = T.intro;
    usageEl = el('p', { class: 'usage-estimate' });
    const calloutParts = () => [
      el('p', { text: T.agentMode }),
      usageEl,
      el('p', { class: 'model-title', text: T.modelsTitle }),
      el('ul', { class: 'model-list' }, T.models.map((line) => el('li', { text: line }))),
    ];
    if (agentEl) agentEl.replaceChildren(...calloutParts());
    if (requiredEl) requiredEl.textContent = T.required;
    const required = (text) => [text, el('span', { class: 'required-mark', 'aria-hidden': 'true', text: ' *' })];
    outputEl = el('div', { class: 'prompt-output' }, [
      el('h3', { text: T.preview }),
      previewEl,
      el('div', { class: 'prompt-actions' }, [copyBtn]),
    ]);
    root.replaceChildren(
      ...(introEl ? [] : [el('p', { text: T.intro })]),
      ...(agentEl ? [] : [el('div', { class: 'prompt-callout is-warning' }, calloutParts())]),
      ...(requiredEl ? [] : [el('p', { class: 'muted', text: T.required })]),
      el('fieldset', { class: 'prompt-purpose', 'aria-required': 'true' }, [
        el('legend', {}, required(T.purpose)),
        el('div', { class: 'purpose-cards' }, [
          purposeCard('private', T.private, T.privateText),
          purposeCard('public', T.public, T.publicText),
        ]),
        el('p', { class: 'muted prompt-stance', text: T.stance }),
      ]),
      el('fieldset', { 'aria-required': 'true' }, [
        el('legend', {}, [...required(T.sites), el('span', { class: 'field-note', text: T.sitesNote })]),
        (selectAllBtn = el('button', {
          type: 'button',
          class: 'site-select-all',
          onclick: () => {
            const all = PROMPT_SITES.every((site) => form.sites.has(site));
            for (const site of PROMPT_SITES) {
              if (all) form.sites.delete(site);
              else form.sites.add(site);
            }
            for (const box of root.querySelectorAll('.site-chips input')) box.checked = !all;
            drawSplitRows();
            refresh();
          },
        })),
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
                  drawSplitRows();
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
              drawSplitRows();
              refresh();
            },
          }),
        ]),
      ]),
      el('fieldset', {}, [
        el('legend', { text: T.split }),
        radio('prompt-split', 'even', T.splitEven, form.splitMode === 'even', () => {
          form.splitMode = 'even';
          drawSplitRows();
          refresh();
        }),
        radio('prompt-split', 'custom', T.splitCustom, form.splitMode === 'custom', () => {
          form.splitMode = 'custom';
          drawSplitRows();
          refresh();
        }),
        (splitRowsEl = el('div', { class: 'split-rows' })),
        (splitErrorEl = el('p', { class: 'field-error', role: 'alert' })),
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
            type: 'text',
            inputmode: 'numeric',
            pattern: '[0-9]*',
            maxlength: '4',
            value: String(form.days),
            'aria-label': T.periodDays,
            oninput: (e) => {
              const digits = e.target.value.replace(/\D/g, '');
              if (digits !== e.target.value) e.target.value = digits;
              form.days = digits;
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
        (periodErrorEl = el('p', { class: 'field-error', role: 'alert' })),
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
        el('span', { text: T.exclude }),
        el('textarea', {
          class: 'exclude-input',
          rows: '2',
          // A textarea's text is its value (a value attribute would be ignored on redraw).
          text: form.exclude,
          oninput: (e) => {
            form.exclude = e.target.value;
            refresh();
          },
        }),
        el('small', { class: 'field-help', text: T.excludeHelp }),
      ]),
      el('label', { class: 'field' }, [
        el('span', {}, [...required(T.max), el('span', { class: 'field-note', text: T.maxNote })]),
        // Digits only: anything else (dots, commas, signs, letters) is removed as it is typed.
        el('input', {
          type: 'text',
          inputmode: 'numeric',
          pattern: '[0-9]*',
          maxlength: '5',
          required: '',
          'aria-required': 'true',
          value: String(form.max),
          oninput: (e) => {
            const digits = e.target.value.replace(/\D/g, '');
            if (digits !== e.target.value) e.target.value = digits;
            form.max = digits;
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
      el('fieldset', {}, [
        el('legend', { text: T.relocationTitle }),
        el('label', { class: 'check-label' }, [
          el('input', {
            type: 'checkbox',
            ...(form.relocation ? { checked: '' } : {}),
            onchange: (e) => {
              form.relocation = e.target.checked;
              refresh();
            },
          }),
          el('span', { text: T.relocation }, [el('small', { text: T.relocationHelp })]),
        ]),
      ]),
      outputEl,
      statusEl
    );
    drawSplitRows();
    refresh();
  };

  return { render, refresh };
}
