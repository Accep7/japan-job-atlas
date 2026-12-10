// In-app column guide for Use your own data (EN/JA/RU), condensed from web/templates/IMPORT-GUIDE.md.

import { MAX_IMPORT_ROWS } from '../config.js';
import { el } from './dom.js';

const ROWS_LIMIT = MAX_IMPORT_ROWS.toLocaleString('en-US');

export const GUIDE = {
  en: {
    fileTitle: 'The file',
    fileRules: [
      'One CSV file (or tab-separated .tsv), UTF-8 with or without BOM; Shift_JIS files from Japanese Excel are converted automatically. The first row holds the column names.',
      'Column names are case-insensitive and their order does not matter. Unknown columns are ignored and listed after loading.',
      `One row = one job posting. Up to ${ROWS_LIMIT} rows per file.`,
      'List cells (skills, data domain) separate items with a pipe: Power BI | SQL | Excel, advanced. Commas inside an item are fine.',
      'Placeholders count as not stated: -, n/a, none, unknown, undisclosed, negotiable, not stated, not mentioned, 非公開, 不明, 応相談, 記載なし, —.',
      'Full-width characters (Ｅｘｃｅｌ, ２年以上, Ｎ２) are converted to normal width first.',
      'Full-time jobs only. Part-time (パート, アルバイト) and freelance (業務委託) postings do not belong in the file: the agent prompt skips them. If a file still has such rows, they are left out and counted in the load report.',
      'Values the atlas cannot read open a review before the map switches: choose what they mean, or leave them as not stated. Your choices are remembered in this browser for future uploads; Save mapping / Load mapping moves them as a CSV.',
      'Your file is read in this browser and kept only in this browser’s storage, so it survives reloads. Nothing is uploaded. Once your file is loaded, Clear my data removes it: the link next to “Your CSV” in the map’s title card, or the button at the bottom of the Upload tab.',
    ],
    columnsTitle: 'Columns',
    head: ['Column', 'What to put in it', 'Powers', 'If missing'],
    groups: [
      ['Required', [
        ['title', 'Job title as posted. Data Analyst (Power BI), 大型ドライバー', 'Posting list in the area panel', 'The file is rejected'],
        ['location', 'Work location as stated, any precision, English or Japanese. 東京都港区, Minato-ku, Tokyo, Osaka, 神奈川県横浜市西区. If several, the first recognized one places the posting; a later address in the same prefecture adds the detail. A station name (新宿, 新宿駅) places it when no city or ward is named. Remote, Japan, 全国 and unrecognized places are kept but have no place on the map; the button under Location evidence opens them.', 'The map: prefecture, region, metro area, wards of the 16 core cities', 'The file is rejected (unless prefecture or location_code is given)'],
      ]],
      ['Recommended', [
        ['id', 'Your own unique ID per posting', 'Duplicate check', 'Made from url, otherwise the row number'],
        ['url', 'Link to the original posting (http(s):// only)', 'Links on posting cards', 'Postings show without a link'],
        ['site', 'Where it came from: LinkedIn, Indeed, doda…', 'Sources line under the title', 'Sources line hidden'],
        ['company', 'Employer name. 非公開, Confidential count as anonymous.', 'Top companies, posting cards', 'Top companies hidden'],
        ['prefecture', 'Prefecture, to disambiguate the location (e.g. Fuchu + Hiroshima)', 'Location matching', 'Location text alone is used'],
        ['location_code', 'Official five-digit municipality code; overrides names', 'Exact placement', 'Names are matched'],
      ]],
      ['Parsed for you (free text)', [
        ['salary', '400万円〜600万円, 年収500万円, 4,000,000-6,000,000 JPY, 5M–7M, 月給30万円 (×12), from 5M. A single amount is both min and max. Hourly or daily pay is left as not stated unless a monthly equivalent is given. Or use salary_min / salary_max as numbers (yen, or millions under 1,000).', 'Salary medians and bands, Salary band filter', 'Salary section and filter hidden'],
        ['experience', 'Required experience only: 3年以上, 3+ years, 未経験可 / 経験不問 (= 0)', 'Experience filter and chart', 'Hidden'],
        ['jp_level', 'ネイティブ, ビジネスレベル, 日常会話, JLPT N2, 不問', 'Japanese level and JLPT filters and charts', 'Hidden'],
        ['en_level', 'Business level, TOEIC 800, ビジネス英語, Native', 'English level and TOEIC filters and charts', 'Hidden'],
        ['employment_type', '正社員, Permanent, 契約社員, Contract, 派遣, 紹介予定派遣 → 正社員 / 契約社員 / 派遣社員', 'Employment type filter and chart', 'Hidden'],
        ['work_style', 'Remote, フルリモート, Hybrid, 一部在宅, On-site, 出社 → Remote / Hybrid / On-site. Other wording counts as not stated.', 'Work style filter and chart', 'Hidden'],
      ]],
      ['Skills', [
        ['skills_must', 'Required skills, separated by |. Shown as written; case and width differences are merged, different names (エクセル vs Excel) are not.', 'Skills ranking in the area panel', 'Skills section hidden'],
        ['skills_welcome', 'Nice-to-have skills, same format', 'Welcome list', 'Hidden'],
      ]],
      ['Your own categories (any values)', [
        ['role_family', 'Groups of similar roles: Data analyst, BI developer…', 'Role family filter and chart', 'Hidden'],
        ['industry', 'Employer’s industry in 10–20 broad groups', 'Industry filter and chart', 'Hidden'],
        ['data_domain', 'Business areas, separated by |: Sales | Marketing', 'Data domain filter and chart', 'Hidden'],
      ]],
      ['Fixed categories (Japanese equivalents accepted)', [
        ['company_origin', 'Japanese (日系) / Foreign-affiliated (外資系)', 'Company origin filter and chart', 'Hidden'],
        ['employment_source', 'Direct (company) (直接雇用) / Recruiter (人材紹介) / Dispatch (haken) (派遣)', 'Employment source filter and chart', 'Hidden'],
        ['transfer_risk', 'From the posting text only. No: says 転勤なし, or fully remote. Possible: transfers possible (転勤あり, 勤務地変更の可能性あり) or several work sites listed. High-risk: expected or required (全国転勤, 転勤必須). Blank = not mentioned; an unknown workplace is not High-risk.', 'Transfer risk filter and chart', 'Hidden'],
        ['relocation_support', 'Yes / No: relocation or visa support for moving to Japan explicitly offered, or explicitly not (or the job requires living in Japan already). Blank = not mentioned.', 'Relocation support filter, chart and analytics button', 'Hidden'],
        ['employment_type_basis, employment_source_basis', 'Stated / Inferred / Assumed worst', 'Include assumed-worst employment switch', 'Switch has no effect'],
        ['seniority', 'Junior / Mid / Senior / Manager+ (ジュニア or 若手, ミドル or 中堅, シニア, 管理職)', 'Seniority filter and chart', 'Hidden'],
        ['education', 'High school / Associate / vocational / Bachelor / Master / Doctorate / None required (高卒, 短大・専門卒, 大卒, 修士, 博士, 学歴不問)', 'Education chart', 'Hidden'],
        ['work_model', 'In-house (自社内) / Client projects (客先) / Dispatch (派遣・SES常駐)', 'Work model filter and chart', 'Hidden'],
        ['location_assumed', 'Best-guess work location when the posting does not state one, e.g. the HQ. Same formats as location.', 'Location evidence switch (Stated locations only / Assumed locations)', 'The map uses location only'],
      ]],
      ['Keyword surveys only', [
        ['matched_keywords', 'Which of your keywords the posting mentions, separated by |: Power BI | Tableau', 'Matched keyword filter and chart', 'Hidden'],
        ['required_keywords', 'Which of the matched keywords are MUST requirements (必須), same format. Preferred (歓迎) mentions do not count.', 'Required keywords filter and chart', 'Hidden'],
        ['focus_duty', 'Full depth only. Core / Listed duty / Requirement only / Nice-to-have only: how central the most central matched keyword is', 'Keyword-duty chart', 'Hidden'],
      ]],
    ],
    levelsTitle: 'What you get with each level of data',
    levels: [
      ['title + location', 'Map counts by prefecture, region, metro area and core-city wards; posting list per area'],
      ['+ url, site, company', 'Links, sources line, Top companies'],
      ['+ parsed columns', 'Salary, language, experience, employment-type and work-style filters and charts'],
      ['+ skills', 'Skills ranking per area'],
      ['+ judgment columns', 'Role family, industry, company origin, employment source, transfer risk, seniority, education, work model, assumed-location and worst-case switches'],
    ],
  },
  ja: {
    fileTitle: 'ファイル',
    fileRules: [
      'CSVファイル1つ（タブ区切りの.tsvも可）、UTF-8（BOMの有無は問いません）。1行目は列名です。日本語版ExcelのShift_JISファイルは自動で変換します。',
      '列名は大文字・小文字を区別せず、順序も問いません。未対応の列は無視し、読み込み後に一覧表示します。',
      `1行＝1件の求人。1ファイル最大${ROWS_LIMIT}行です。`,
      'リスト形式のセル（スキル、データ領域）は「|」で区切ります。例：Power BI | SQL | Excel, advanced。項目内のカンマは問題ありません。',
      '次のような値は「記載なし」として扱います：-、n/a、none、unknown、undisclosed、negotiable、not stated、not mentioned、非公開、不明、応相談、記載なし、—。',
      '全角文字（Ｅｘｃｅｌ、２年以上、Ｎ２）は先に半角に変換します。',
      'フルタイムの求人のみ対象です。パート・アルバイトと業務委託の求人はファイルに含めません（エージェント用プロンプトでは収集対象外です）。それでも含まれていた行は除外し、読み込み結果に件数を表示します。',
      '読み取れない値があると、地図に反映する前に確認画面が開きます。意味を選ぶか「記載なし」のままにしてください。選択はこのブラウザに保存され、今後の読み込みにも使われます。「選択を保存／読み込む」でCSVとして持ち運べます。',
      'ファイルはこのブラウザ内で読み込み、このブラウザの保存領域にだけ保存するため、再読み込み後も残ります。サーバーには送信しません。ファイルを読み込むと、地図の見出しカードの「あなたのCSV」の横と「読み込み」タブの下に「データを消去」が表示され、そこから削除できます。',
    ],
    columnsTitle: '列',
    head: ['列', '内容', '使われる機能', 'ない場合'],
    groups: [
      ['必須', [
        ['title', '求人に記載の職種名。Data Analyst (Power BI)、大型ドライバー', 'エリアパネルの求人一覧', 'ファイルを読み込めません'],
        ['location', '記載どおりの勤務地（精度・言語は問いません）。東京都港区、Minato-ku, Tokyo、Osaka、神奈川県横浜市西区。複数ある場合は最初に特定できたものを使い、同じ都道府県の住所が後にあれば詳しい場所を補います。市区町村がなく駅名（新宿、新宿駅）がある場合は駅の所在地に配置します。Remote、Japan、全国や特定できない勤務地の求人は残しますが、地図には配置しません。「所在地の根拠」の下のボタンで確認できます。', '地図：都道府県、地方、大都市圏、16都市の区', 'ファイルを読み込めません（prefectureまたはlocation_codeがある場合を除く）'],
      ]],
      ['推奨', [
        ['id', '求人ごとの固有ID', '重複チェック', 'url、なければ行番号から作成'],
        ['url', '元の求人へのリンク（http(s)://のみ）', '求人カードのリンク', 'リンクなしで表示'],
        ['site', '掲載元：LinkedIn、Indeed、doda など', 'タイトル下の掲載元表示', '掲載元表示を隠す'],
        ['company', '企業名。非公開、Confidentialは匿名扱い', '主な企業、求人カード', '主な企業を隠す'],
        ['prefecture', '勤務地を特定するための都道府県（例：府中＋広島県）', '所在地の照合', '勤務地の文字列のみで照合'],
        ['location_code', '5桁の全国地方公共団体コード。名前より優先', '正確な配置', '名前で照合'],
      ]],
      ['自動で解析（自由記述）', [
        ['salary', '400万円〜600万円、年収500万円、4,000,000-6,000,000 JPY、5M–7M、月給30万円（×12）、from 5M。金額が1つなら下限・上限とも同額。時給・日給は月額換算がない限り「記載なし」。数値の場合はsalary_min / salary_max（円、または1,000未満なら百万円単位）も使えます。', '給与の中央値と帯、給与帯フィルター', '給与セクションとフィルターを隠す'],
        ['experience', '必須の経験のみ：3年以上、3+ years、未経験可 / 経験不問（＝0年）', '経験年数フィルターとグラフ', '隠す'],
        ['jp_level', 'ネイティブ、ビジネスレベル、日常会話、JLPT N2、不問', '日本語レベル・JLPTのフィルターとグラフ', '隠す'],
        ['en_level', 'Business level、TOEIC 800、ビジネス英語、Native', '英語レベル・TOEICのフィルターとグラフ', '隠す'],
        ['employment_type', '正社員、Permanent、契約社員、Contract、派遣、紹介予定派遣 → 正社員 / 契約社員 / 派遣社員', '雇用形態のフィルターとグラフ', '隠す'],
        ['work_style', 'Remote、フルリモート、Hybrid、一部在宅、On-site、出社 → Remote / Hybrid / On-site。その他の表現は「記載なし」', '働き方のフィルターとグラフ', '隠す'],
      ]],
      ['スキル', [
        ['skills_must', '必須スキルを「|」区切りで。記載どおり表示し、大文字・小文字や全角・半角の違いはまとめますが、別名（エクセルとExcel）はまとめません。', 'エリアパネルのスキル順位', 'スキルセクションを隠す'],
        ['skills_welcome', '歓迎スキル（同じ形式）', '歓迎スキル一覧', '隠す'],
      ]],
      ['独自の分類（値は自由）', [
        ['role_family', '似た職種のグループ：Data analyst、BI developer など', '職種グループのフィルターとグラフ', '隠す'],
        ['industry', '企業の業界（10〜20の大分類）', '業界のフィルターとグラフ', '隠す'],
        ['data_domain', '業務領域を「|」区切りで：Sales | Marketing', 'データ領域のフィルターとグラフ', '隠す'],
      ]],
      ['決まった分類（日本語表記も可）', [
        ['company_origin', 'Japanese（日系）/ Foreign-affiliated（外資系）', '企業区分のフィルターとグラフ', '隠す'],
        ['employment_source', 'Direct (company)（直接雇用）/ Recruiter（人材紹介）/ Dispatch (haken)（派遣）', '雇用元のフィルターとグラフ', '隠す'],
        ['transfer_risk', '求人の記載のみで判断。No：「転勤なし」と明記、またはフルリモート。Possible：転勤の可能性あり（転勤あり、勤務地変更の可能性あり）、または複数の勤務地を記載。High-risk：転勤が前提・必須（全国転勤、転勤必須）。空欄＝記載なし。勤務地が不明・推定でもHigh-riskにはしません。', '転勤リスクのフィルターとグラフ', '隠す'],
        ['relocation_support', 'Yes / No：日本への移住・ビザのサポートを明記、または明確になし（日本在住が必須を含む）。空欄＝記載なし', '移住サポートのフィルター・グラフ・分析ボタン', '隠す'],
        ['employment_type_basis, employment_source_basis', 'Stated / Inferred / Assumed worst', '「雇用条件の保守的推定を含む」スイッチ', 'スイッチは効果なし'],
        ['seniority', 'Junior / Mid / Senior / Manager+（ジュニア・若手、ミドル・中堅、シニア、管理職）', 'ポジションのレベルのフィルターとグラフ', '隠す'],
        ['education', 'High school / Associate / vocational / Bachelor / Master / Doctorate / None required（高卒、短大・専門卒、大卒、修士、博士、学歴不問）', '学歴のグラフ', '隠す'],
        ['work_model', 'In-house（自社内）/ Client projects（客先）/ Dispatch（派遣・SES常駐）', '就業形態のフィルターとグラフ', '隠す'],
        ['location_assumed', '求人に勤務地がない場合の推定勤務地（本社など）。locationと同じ形式', '所在地の根拠スイッチ（明記された所在地のみ / 推定所在地を含む）', 'locationのみで地図を作成'],
      ]],
      ['キーワード調査のみ', [
        ['matched_keywords', '求人が言及しているキーワード（|区切り）：Power BI | Tableau', '一致したキーワードのフィルターとグラフ', '隠す'],
        ['required_keywords', '一致したキーワードのうち「必須」の応募条件にあるもの（同じ形式）。「歓迎」は含みません。', '必須のキーワードのフィルターとグラフ', '隠す'],
        ['focus_duty', '詳細の深さのみ。Core / Listed duty / Requirement only / Nice-to-have only：一致したキーワードのうち最も中心的なものが、仕事でどれだけ中心か', 'キーワード業務のグラフ', '隠す'],
      ]],
    ],
    levelsTitle: 'データ量ごとに使える機能',
    levels: [
      ['title + location', '都道府県・地方・大都市圏・16都市の区ごとの件数、エリアごとの求人一覧'],
      ['+ url、site、company', 'リンク、掲載元表示、主な企業'],
      ['+ 自動解析の列', '給与、語学、経験、雇用形態、働き方のフィルターとグラフ'],
      ['+ スキル', 'エリアごとのスキル順位'],
      ['+ 判断の列', '職種グループ、業界、企業区分、雇用元、転勤リスク、ポジションのレベル、学歴、就業形態、推定所在地・保守的推定のスイッチ'],
    ],
  },
  ru: {
    fileTitle: 'Файл',
    fileRules: [
      'Один CSV-файл (или .tsv с табуляцией), UTF-8 с BOM или без. В первой строке — названия столбцов. Файлы Shift_JIS из японского Excel преобразуются автоматически.',
      'Регистр названий столбцов и их порядок не важны. Неизвестные столбцы пропускаются и перечисляются после загрузки.',
      `Одна строка — одна вакансия. До ${ROWS_LIMIT} строк в файле.`,
      'В ячейках-списках (навыки, предметная область) элементы разделяются вертикальной чертой: Power BI | SQL | Excel, advanced. Запятые внутри элемента допустимы.',
      'Заглушки считаются как «не указано»: -, n/a, none, unknown, undisclosed, negotiable, not stated, not mentioned, 非公開, 不明, 応相談, 記載なし, —.',
      'Полноширинные символы (Ｅｘｃｅｌ, ２年以上, Ｎ２) сначала приводятся к обычной ширине.',
      'Только полная занятость. Вакансиям с частичной занятостью (パート, アルバイト) и фрилансом (業務委託) в файле не место: промпт для агента их пропускает. Если такие строки всё же есть, они исключаются и учитываются в отчёте о загрузке.',
      'Если атлас не может прочитать значения, перед обновлением карты открывается проверка: выберите, что они означают, или оставьте «не указано». Ваш выбор запоминается в этом браузере для следующих загрузок; «Сохранить / Загрузить сопоставления» переносит его в CSV.',
      'Файл читается в этом браузере и хранится только в его хранилище, поэтому сохраняется после перезагрузки. Ничего не отправляется на сервер. После загрузки файла его можно удалить кнопкой «Удалить мои данные»: ссылка рядом с «Ваш CSV» в заголовке карты или кнопка внизу вкладки «Загрузка».',
    ],
    columnsTitle: 'Столбцы',
    head: ['Столбец', 'Что указать', 'Для чего', 'Если нет'],
    groups: [
      ['Обязательные', [
        ['title', 'Название должности, как в вакансии. Data Analyst (Power BI), 大型ドライバー', 'Список вакансий в панели области', 'Файл не принимается'],
        ['location', 'Место работы, как указано, с любой точностью, на английском или японском. 東京都港区, Minato-ku, Tokyo, Osaka, 神奈川県横浜市西区. Если мест несколько, используется первое распознанное; адрес дальше в той же префектуре уточняет место. Если город или район не указан, место определяется по станции (新宿, 新宿駅). Remote, Japan, 全国 и нераспознанные места сохраняются, но не попадают на карту; их открывает кнопка под «Источник места работы».', 'Карта: префектура, регион, агломерация, районы 16 крупных городов', 'Файл не принимается (если нет prefecture или location_code)'],
      ]],
      ['Рекомендуемые', [
        ['id', 'Ваш уникальный ID для каждой вакансии', 'Проверка дублей', 'Берётся из url, иначе номер строки'],
        ['url', 'Ссылка на исходную вакансию (только http(s)://)', 'Ссылки в карточках вакансий', 'Вакансии без ссылок'],
        ['site', 'Откуда вакансия: LinkedIn, Indeed, doda…', 'Строка источников под заголовком', 'Строка источников скрыта'],
        ['company', 'Название работодателя. 非公開 и Confidential считаются анонимными.', 'Основные компании, карточки вакансий', 'Основные компании скрыты'],
        ['prefecture', 'Префектура, чтобы уточнить место (например, Fuchu + Hiroshima)', 'Сопоставление места', 'Используется только текст места'],
        ['location_code', 'Официальный пятизначный код муниципалитета; важнее названий', 'Точное размещение', 'Сопоставляются названия'],
      ]],
      ['Разбираются автоматически (свободный текст)', [
        ['salary', '400万円〜600万円, 年収500万円, 4,000,000-6,000,000 JPY, 5M–7M, 月給30万円 (×12), from 5M. Одна сумма — и минимум, и максимум. Почасовая или дневная оплата остаётся «не указано», если не дан месячный эквивалент. Можно вместо этого указать числа в salary_min / salary_max (в иенах или в миллионах, если меньше 1000).', 'Медианы и диапазоны зарплат, фильтр по диапазону', 'Раздел и фильтр зарплат скрыты'],
        ['experience', 'Только обязательный опыт: 3年以上, 3+ years, 未経験可 / 経験不問 (= 0)', 'Фильтр и график опыта', 'Скрыто'],
        ['jp_level', 'ネイティブ, ビジネスレベル, 日常会話, JLPT N2, 不問', 'Фильтры и графики японского языка и JLPT', 'Скрыто'],
        ['en_level', 'Business level, TOEIC 800, ビジネス英語, Native', 'Фильтры и графики английского языка и TOEIC', 'Скрыто'],
        ['employment_type', '正社員, Permanent, 契約社員, Contract, 派遣, 紹介予定派遣 → 正社員 / 契約社員 / 派遣社員', 'Фильтр и график типа занятости', 'Скрыто'],
        ['work_style', 'Remote, フルリモート, Hybrid, 一部在宅, On-site, 出社 → Remote / Hybrid / On-site. Другие формулировки считаются «не указано».', 'Фильтр и график формата работы', 'Скрыто'],
      ]],
      ['Навыки', [
        ['skills_must', 'Обязательные навыки через |. Показываются как записаны; различия в регистре и ширине символов объединяются, разные названия (エクセル и Excel) — нет.', 'Рейтинг навыков в панели области', 'Раздел навыков скрыт'],
        ['skills_welcome', 'Желательные навыки в том же формате', 'Список желательных', 'Скрыто'],
      ]],
      ['Ваши категории (любые значения)', [
        ['role_family', 'Группы похожих должностей: Data analyst, BI developer…', 'Фильтр и график групп должностей', 'Скрыто'],
        ['industry', 'Отрасль работодателя, 10–20 крупных групп', 'Фильтр и график отраслей', 'Скрыто'],
        ['data_domain', 'Предметные области через |: Sales | Marketing', 'Фильтр и график предметных областей', 'Скрыто'],
      ]],
      ['Фиксированные категории (японские варианты тоже принимаются)', [
        ['company_origin', 'Japanese (日系) / Foreign-affiliated (外資系)', 'Фильтр и график происхождения компании', 'Скрыто'],
        ['employment_source', 'Direct (company) (直接雇用) / Recruiter (人材紹介) / Dispatch (haken) (派遣)', 'Фильтр и график источника найма', 'Скрыто'],
        ['transfer_risk', 'Только по тексту вакансии. No: указано 転勤なし или работа полностью удалённая. Possible: переезд возможен (転勤あり, 勤務地変更の可能性あり) или указано несколько мест работы. High-risk: переезд ожидается или обязателен (全国転勤, 転勤必須). Пусто = не упомянуто; неизвестное место работы — не High-risk.', 'Фильтр и график риска переезда', 'Скрыто'],
        ['relocation_support', 'Yes / No: помощь с переездом или визой в Японию явно предлагается или явно нет (в том числе если нужно уже жить в Японии). Пусто = не упомянуто.', 'Фильтр, график и кнопка аналитики поддержки переезда', 'Скрыто'],
        ['employment_type_basis, employment_source_basis', 'Stated / Inferred / Assumed worst', 'Переключатель «Учитывать худшие допущения о найме»', 'Переключатель ни на что не влияет'],
        ['seniority', 'Junior / Mid / Senior / Manager+ (ジュニア или 若手, ミドル или 中堅, シニア, 管理職)', 'Фильтр и график уровня позиции', 'Скрыто'],
        ['education', 'High school / Associate / vocational / Bachelor / Master / Doctorate / None required (高卒, 短大・専門卒, 大卒, 修士, 博士, 学歴不問)', 'График образования', 'Скрыто'],
        ['work_model', 'In-house (自社内) / Client projects (客先) / Dispatch (派遣・SES常駐)', 'Фильтр и график модели работы', 'Скрыто'],
        ['location_assumed', 'Наиболее вероятное место работы, если в вакансии его нет, например штаб-квартира. Те же форматы, что и в location.', 'Переключатель источника места (только указанные / с предполагаемыми)', 'Карта строится только по location'],
      ]],
      ['Только для опросов по ключевому слову', [
        ['matched_keywords', 'Какие из ваших ключевых слов упоминаются в вакансии, через |: Power BI | Tableau', 'Фильтр и график совпавших ключевых слов', 'Скрыто'],
        ['required_keywords', 'Какие из совпавших ключевых слов входят в обязательные требования (必須), тот же формат. Пожелания (歓迎) не учитываются.', 'Фильтр и график обязательных ключевых слов', 'Скрыто'],
        ['focus_duty', 'Только при полной глубине. Core / Listed duty / Requirement only / Nice-to-have only: насколько центрально самое важное из совпавших ключевых слов', 'График роли ключевого слова', 'Скрыто'],
      ]],
    ],
    levelsTitle: 'Что даёт каждый уровень данных',
    levels: [
      ['title + location', 'Число вакансий по префектурам, регионам, агломерациям и районам крупных городов; список вакансий по областям'],
      ['+ url, site, company', 'Ссылки, строка источников, основные компании'],
      ['+ разбираемые столбцы', 'Фильтры и графики зарплаты, языков, опыта, типа занятости и формата работы'],
      ['+ навыки', 'Рейтинг навыков по областям'],
      ['+ экспертные столбцы', 'Группы должностей, отрасль, происхождение компании, источник найма, риск переезда, уровень позиции, образование, модель работы, переключатели предполагаемых мест и худших допущений'],
    ],
  },
};

/** Render the guide into `root` for the given language. */
export function renderImportGuide(root, lang) {
  const g = GUIDE[lang] || GUIDE.en;
  root.replaceChildren(
    el('h3', { text: g.fileTitle }),
    el('ul', {}, g.fileRules.map((rule) => el('li', { text: rule }))),
    el('h3', { text: g.columnsTitle }),
    ...g.groups.map(([groupTitle, rows]) =>
      el('div', { class: 'guide-group' }, [
        el('h4', { text: groupTitle }),
        el('div', { class: 'table-scroll' }, [
          el('table', { class: 'guide-table' }, [
            el('thead', {}, [el('tr', {}, g.head.map((h) => el('th', { scope: 'col', text: h })))]),
            el(
              'tbody',
              {},
              rows.map(([column, what, powers, missing]) =>
                el('tr', {}, [
                  el('th', { scope: 'row' }, [el('code', { text: column })]),
                  el('td', { text: what }),
                  el('td', { text: powers }),
                  el('td', { text: missing }),
                ])
              )
            ),
          ]),
        ]),
      ])
    ),
    el('h3', { text: g.levelsTitle }),
    el('dl', { class: 'guide-levels' }, g.levels.flatMap(([have, get]) => [el('dt', { text: have }), el('dd', { text: get })]))
  );
}
