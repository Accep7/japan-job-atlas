export const ui={
 "en": {
  "collapseHeader": "Collapse header",
  "expandHeader": "Expand header",
  "chooseFile": "Choose file",
  "noFileChosen": "No file chosen",
  "rawIgnored": "{n} private/raw columns ignored",
  "zoomData": "Zoom to data",
  "menu": "Menu",
  "regionBreakdown": "Postings by prefecture",
  "ownData": "Use your own data",
  "about": "About",
  "explore": "JAPAN · JOB MARKET EXPLORER",
  "filters": "Filters",
  "refine": "Refine your view",
  "postings": "Postings",
  "scaleNote": "Log scale · colour follows log(1 + count), recalculated after every filter.",
  "zeroNote": "0 postings · inactive",
  "mapHint": "Select a blue area to explore. Scroll or pinch to zoom. Smaller labels appear as you zoom in.",
  "loading": "Loading the atlas…",
  "noResults": "No postings match these filters.",
  "back": "‹ Back to Japan",
  "elsewhere": "Elsewhere / ward not stated",
  "areaInsight": "Area insights",
  "resetFilters": "Reset filters",
  "showMap": "Show map",
  "aboutTitle": "About this atlas",
  "uploadIntro": "Explore your own Japan job dataset. Start with the two CSV templates, keep their column names, then upload both files below. Only key and a prefecture or mapped assumed city are needed for a posting; all other posting fields are optional.",
  "privacy": "Your files stay in this browser tab’s memory. Nothing is uploaded or saved to a server.",
  "postingTemplate": "Postings template ↓",
  "skillsTemplate": "Skills template ↓",
  "schemaDownload": "Full column reference ↓",
  "schemaTitle": "Schema & allowed values",
  "schemaNote": "Blank cells remain null and display as “not stated”. Placeholder words are categories. List values use semicolons. Salaries are annual, in millions of JPY. Geographic fields are derived from the city mapping. Empty skills files must still have the required header.",
  "postingsCsv": "1. Postings CSV",
  "skillsCsv": "2. Posting skills CSV",
  "validateLoad": "Validate & load",
  "restore": "Reset to the original dataset",
  "refresh": "Refresh current source",
  "prefecture": "Prefecture",
  "region": "Region",
  "metro_area": "Metro",
  "assumed": "Assumed locations",
  "stated": "Stated locations only",
  "location": "Location evidence",
  "locationHelp": "Assumed includes employer/client HQ and agency-office proxies. Stated mode uses only the actual city.",
  "duty": "{subject} responsibility",
  "direct": "Direct {subject} duty only",
  "allDuty": "All mentions",
  "worst": "Include assumed-worst employment",
  "worstHelp": "Include conservative assumptions about contract type and employer source.",
  "role_family": "Role family",
  "jp_level": "Japanese level",
  "en_level": "English level",
  "salary_band": "Salary band",
  "company_origin": "Company origin",
  "employment_source": "Employment source",
  "work_style": "Work style",
  "all": "All",
  "count": "{n} of {total} postings",
  "excluded": "{n} excluded: actual city undisclosed or missing",
  "share": "postings · {share}% of filtered total",
  "drillCity": "Explore {city}’s wards",
  "cityNotStated": "{n} more postings in {prefecture} have no city and are not placed in the metro view.",

  "wardTitle": "{city} · wards",
  "elsewhereHelp": "Includes known locations outside the wards, unspecified wards, and remote records. Does not assign them to a ward.",
  "salary": "Salary · JPY millions / year",
  "medians": "Median advertised lower / upper bound",
  "medianHelp": "Computed separately among disclosed values; not a median offer or midpoint.",
  "years_bucket": "Experience",
  "jlpt_required": "JLPT requirement",
  "toeic_required": "TOEIC requirement",
  "industry": "Industry",
  "data_domain_clean": "Data domain",
  "employment_type_jp": "Employment type",
  "transfer_risk": "Transfer risk",
  "focus_duty": "{subject} duty",
  "skills": "Skills",
  "top": "Top N",
  "percent": "≥ X% of postings",
  "pareto": "Pareto · cumulative X%",
  "thresholdHelp": "Top N: most common N skills. ≥ X%: skills present in at least X% of area postings. Pareto: shortest ranked list reaching X% of deduplicated mentions, calculated separately for MUST and WELCOME.",
  "must": "MUST · REQUIRED",
  "welcome": "WELCOME · PREFERRED",
  "none": "No data",
  "topCompanies": "Top companies",
  "originalLinks": "Original postings",
  "openOriginal": "Open original posting in a new tab",
  "schemaColumn": "Column",
  "schemaType": "Type / required",
  "schemaAllowed": "Allowed values",
  "required": "required",
  "optional": "optional",
  "freeText": "Free text",
  "loadSuccess": "Loaded {n} postings. The map now uses your files.",
  "locationReport": "Location best guesses: {guesses}. Location warnings: {warnings}.",
  "locationWarning": "Row {row}: ambiguous ward “{value}”; kept at the known city/prefecture level, or unmapped when no context is available.",
  "uploadTitle": "Your uploaded job data · {subject}",
  "uploadSource": "Local CSV files · memory only",
  "errors": "Please correct {n} issue(s):",
  "fileError": "Could not read the files. Choose both CSV files again.",
  "refreshSuccess": "Source refreshed.",
  "themeSystem": "Theme: system",
  "themeLight": "Theme: light",
  "themeDark": "Theme: dark",
  "close": "Close",
  "zoomIn": "Zoom in",
  "zoomOut": "Zoom out",
  "zoomReset": "Fit Japan · 100%",
  "filterOpen": "Open filters",
  "filterClose": "Close filters",
  "detailClose": "Close details",
  "resizeDetails": "Resize details: peek, half, full",
  "skip": "Skip to map",
  "mapAria": "Interactive map of job postings in Japan",
  "viewAria": "Map view",
  "updated": "Dataset · {date}",
  "schemaPosting": "Postings",
  "schemaSkills": "Posting skills",
  "mobileAbout": "About & methodology",
  "mobileUpload": "Use your own data",
  "dataLimitation": "This is a snapshot of selected public listings, not a census of vacancies. Listings may expire or overlap. Counts describe postings, not hires; missing salary or language information is not inferred.",
  "method": "This dataset contains {n} public {subject} job postings in Japan. Categories are normalised and skills use {skills} canonical tags. The source list is derived from the loaded table. Original links open the publisher?s posting.",
  "assumption": "“Assumed” uses stated evidence first, then employer or client headquarters, with agency offices as a fallback. These are location proxies and may differ from the workplace. Conservative employment assumptions are flagged and can be excluded using the filters. “Stated only” derives geography from the actual city; a ward is never inferred from a missing actual ward.",
  "methodTitle": "A transparent snapshot",
  "locationTitle": "How to read assumptions",
  "limitsTitle": "Limits of the data",
  "mapCreditTitle": "Map data & attribution",
  "mapCredit": "Sources: MLIT N03 2024 administrative boundaries; Statistics Bureau 2015 Population Census metro membership; Digital Agency Address Base Registry names. Simplified and aggregated on one shared topology; modified boundaries are not an official map. Public Data License 1.0 (compatible with CC BY 4.0).",
  "localMethod": "The current map uses your local CSV files. Counts, categories and source names reflect the loaded table.",
  "mentioned": "skill mentions",
  "canonical": "canonical skills",
  "public": "public postings",
  "unknownWard": "Ward not stated",
  "subjectQuestion": "What is this dataset about?",
  "keyword": "Keyword",
  "occupation": "Occupation",
  "subjectLabel": "Subject label",
  "subjectHelp": "Keyword: postings mentioning a tool or skill. Occupation: postings for a job role.",
  "subjectExample": "e.g. {example}",
  "occupationExample": "Software engineer",
  "sourcesMore": "+{n} more",
  "sourcesHelp": "Data comes from these sites in the loaded table:"
 },
 "ja": {
  "collapseHeader": "ヘッダーを折りたたむ",
  "expandHeader": "ヘッダーを展開",
  "chooseFile": "ファイルを選択",
  "noFileChosen": "未選択",
  "rawIgnored": "非公開・元データの列を{n}列無視しました",
  "zoomData": "求人のある地域に拡大",
  "menu": "メニュー",
  "regionBreakdown": "都道府県別の内訳",
  "ownData": "データを読み込む",
  "about": "この地図について",
  "explore": "日本の求人を地図で探す",
  "filters": "絞り込み",
  "refine": "表示条件",
  "postings": "求人数",
  "scaleNote": "対数スケール · log(1 + 求人数)で配色。条件変更ごとに再計算します。",
  "zeroNote": "0件 · 選択不可",
  "mapHint": "青い地域を選択して詳細を表示。スクロールやピンチで拡大すると小さい地域のラベルが表示されます。",
  "loading": "地図を読み込み中…",
  "noResults": "条件に一致する求人がありません。",
  "back": "‹ 日本地図に戻る",
  "elsewhere": "区外・区の記載なし",
  "areaInsight": "地域の詳細",
  "resetFilters": "条件をリセット",
  "showMap": "地図を表示",
  "aboutTitle": "この求人地図について",
  "uploadIntro": "日本の求人データを地図で確認できます。2つのCSVテンプレートの列名を維持して、両方を読み込んでください。求人にはkeyと都道府県または対応済みの推定市区町村が必要です。他の求人項目は任意です。",
  "privacy": "ファイルはこのタブのメモリ内だけで処理します。サーバーへの送信・保存は行いません。",
  "postingTemplate": "求人テンプレート ↓",
  "skillsTemplate": "スキルテンプレート ↓",
  "schemaDownload": "全項目の仕様書 ↓",
  "schemaTitle": "スキーマ・許容値",
  "schemaNote": "空欄はnullのまま保持し「記載なし」と表示します。非公開・不明などは独立した分類です。リストはセミコロン区切り。給与は年額・百万円単位です。地理区分は市区町村の対応表から導出します。スキル0件の場合も必須ヘッダーを残してください。",
  "postingsCsv": "1. 求人CSV",
  "skillsCsv": "2. 求人スキルCSV",
  "validateLoad": "検証して読み込む",
  "restore": "元のデータセットに戻す",
  "refresh": "現在のデータを再読込",
  "prefecture": "都道府県",
  "region": "地方",
  "metro_area": "都市圏",
  "assumed": "推定所在地を含む",
  "stated": "明記された所在地のみ",
  "location": "所在地の根拠",
  "locationHelp": "推定には雇用主・顧客の本社や紹介会社の所在地を含みます。「明記された所在地のみ」では、求人に記載された市区町村を使います。",
  "duty": "{subject}の担当業務",
  "direct": "{subject}が主な業務の求人のみ",
  "allDuty": "記載のある全求人",
  "worst": "雇用条件の保守的推定を含む",
  "worstHelp": "契約形態や雇用元の不明部分を保守的に推定した求人を含めます。",
  "role_family": "職種",
  "jp_level": "日本語レベル",
  "en_level": "英語レベル",
  "salary_band": "給与帯",
  "company_origin": "企業区分",
  "employment_source": "雇用元",
  "work_style": "勤務形態",
  "all": "すべて",
  "count": "{total}件中 {n}件",
  "excluded": "{n}件を除外：実際の市区町村が非公開・未記載",
  "share": "件 · 絞り込み後の全体の{share}%",
  "drillCity": "{city}の区を見る",
  "cityNotStated": "{prefecture}には市区町村が未記載の求人が他に{n}件あり、大都市圏表示では配置されません。",

  "wardTitle": "{city} · 区別",
  "elsewhereHelp": "区外の所在地、区の記載がない求人、リモート求人を含みます。特定の区には割り当てません。",
  "salary": "給与 · 年額・百万円",
  "medians": "掲載給与の下限 / 上限の中央値",
  "medianHelp": "開示された下限・上限を個別に集計。提示額や中間値の中央値ではありません。",
  "years_bucket": "経験年数",
  "jlpt_required": "JLPT要件",
  "toeic_required": "TOEIC要件",
  "industry": "業界",
  "data_domain_clean": "データ領域",
  "employment_type_jp": "雇用形態",
  "transfer_risk": "転勤リスク",
  "focus_duty": "{subject}の担当業務",
  "skills": "スキル",
  "top": "上位Nスキル",
  "percent": "求人のX%以上",
  "pareto": "言及数の累積X%",
  "thresholdHelp": "上位N件：多い順にNスキル。X%以上：地域内求人のX%以上に登場するスキル。パレート：重複を除いたスキル言及数の累積がX%に達する最小の上位リスト。必須・歓迎を別々に計算します。",
  "must": "MUST · 必須",
  "welcome": "WELCOME · 歓迎",
  "none": "データなし",
  "topCompanies": "主な企業",
  "originalLinks": "元の求人",
  "openOriginal": "元の求人を新しいタブで開く",
  "schemaColumn": "列名",
  "schemaType": "型・必須",
  "schemaAllowed": "許容値",
  "required": "必須",
  "optional": "任意",
  "freeText": "自由記述",
  "loadSuccess": "{n}件を読み込みました。地図に反映されています。",
  "locationReport": "所在地の推定：{guesses}件。所在地の警告：{warnings}件。",
  "locationWarning": "{row}行目：区名「{value}」を特定できません。判明している市・都道府県単位で集計し、手がかりがない場合は地図に配置しません。",
  "uploadTitle": "読み込んだ求人データ · {subject}",
  "uploadSource": "ローカルCSV · メモリ内のみ",
  "errors": "次の{n}件を修正してください：",
  "fileError": "ファイルを読めませんでした。両方のCSVを選び直してください。",
  "refreshSuccess": "データを再読み込みしました。",
  "themeSystem": "テーマ：システム",
  "themeLight": "テーマ：ライト",
  "themeDark": "テーマ：ダーク",
  "close": "閉じる",
  "zoomIn": "拡大",
  "zoomOut": "縮小",
  "zoomReset": "日本全体を表示 · 100%",
  "filterOpen": "絞り込みを開く",
  "filterClose": "絞り込みを閉じる",
  "detailClose": "詳細を閉じる",
  "resizeDetails": "詳細の高さ：最小・半分・全画面",
  "skip": "地図へ移動",
  "mapAria": "日本の求人数を示すインタラクティブ地図",
  "viewAria": "地図の区分",
  "updated": "データ基準日 · {date}",
  "schemaPosting": "求人",
  "schemaSkills": "求人スキル",
  "mobileAbout": "概要・集計方法",
  "mobileUpload": "データを読み込む",
  "dataLimitation": "一部の公開求人をまとめたスナップショットであり、全求人を網羅する調査ではありません。掲載終了や重複の可能性があります。件数は採用人数ではなく掲載数です。給与や言語要件の未記載部分は推定していません。",
  "method": "日本の{subject}求人{n}件を収録しています。分類を正規化し、{skills}種類のスキルタグを使用します。出典一覧は読み込んだ表から集計しています。元のリンクで掲載サイトを確認できます。",
  "assumption": "「推定」は明記情報を優先し、次に雇用主・顧客の本社、最後に紹介会社の所在地を使います。実際の勤務先とは異なる場合があります。雇用条件の保守的推定にはフラグがあり、絞り込みで除外できます。「明記のみ」では実際の市区町村から地理区分を導出し、区の未記載情報は補完しません。",
  "methodTitle": "調査・集計の方法",
  "locationTitle": "推定所在地について",
  "limitsTitle": "データの制約",
  "mapCreditTitle": "地図データ・出典",
  "mapCredit": "出典：国土交通省・国土数値情報 N03（2024年）、総務省統計局・平成27年国勢調査（大都市圏の構成市区町村）、デジタル庁・アドレス・ベース・レジストリ（名称）。共通境界を簡素化・統合した加工地図です。国が作成した地図ではありません。公共データ利用規約1.0（CC BY 4.0互換）。",
  "localMethod": "現在はローカルCSVを表示しています。件数、分類、求人サイトは読み込んだ表に基づきます。",
  "mentioned": "スキル言及",
  "canonical": "標準スキル",
  "public": "公開求人",
  "unknownWard": "区の記載なし",
  "subjectQuestion": "どのような求人データですか？",
  "keyword": "キーワード",
  "occupation": "職種",
  "subjectLabel": "対象の名前",
  "subjectHelp": "キーワード：ツールやスキルに言及する求人。職種：特定の仕事の求人。",
  "subjectExample": "例：{example}",
  "occupationExample": "ソフトウェアエンジニア",
  "sourcesMore": "ほか{n}件",
  "sourcesHelp": "読み込んだ表に含まれる求人サイト："
 }
};
// Explicit translations for every reviewed category and canonical skill. Brand names stay unchanged.
const pairs=`not stated|記載なし
undisclosed|非公開
unknown|不明
none|なし
other|その他
Other|その他
yes|はい
no|なし
possible|可能性あり
high-risk|高リスク
stated|明記
inferred|推定
assumed worst|保守的推定
stated/inferred|明記・推定
agency office assumed|紹介会社の所在地から推定
client HQ assumed|顧客本社から推定
employer HQ assumed|雇用主本社から推定
client research|顧客情報に基づく
jd clue|求人記載の手がかり
remote|リモート
company|事業会社
direct (company)|直接雇用
haken / agency|派遣・紹介会社
client projects|顧客プロジェクト
dispatch|派遣
in-house|自社内
Japanese|日系
gaishikei (foreign-affiliated)|外資系
core|主担当
listed duty|担当業務に記載
nice-to-have only|歓迎要件のみ
requirement only|応募要件のみ
BI developer / BI engineer|BI開発者・BIエンジニア
FP&A / finance analyst|FP&A・財務アナリスト
IT / PMO / other|IT・PMO・その他
business analyst / process|業務分析・プロセス
consultant|コンサルタント
data analyst|データアナリスト
data engineer|データエンジニア
marketing / ecommerce analyst|マーケティング・EC分析
sales / ops support|営業・業務支援
supply chain / demand planning|サプライチェーン・需要計画
Basic|基礎
Business|ビジネス
Conversational|日常会話
Fluent|流暢
Native|母語
None required|不問
Hybrid|ハイブリッド
On-site|出社
Remote|リモート
Junior|若手
Mid|中堅
Senior|シニア
Manager+|管理職以上
Bachelor|学士
Master|修士
High school|高校
Associate / vocational|短大・専門学校
Arabic|アラビア語
Chinese|中国語
French|フランス語
German|ドイツ語
Italian|イタリア語
Korean|韓国語
Turkish|トルコ語
Dutch|オランダ語
must|必須
welcome|歓迎
Hachioji|八王子市
Hamamatsu|浜松市
Kawasaki|川崎市
Kobe|神戸市
Kusatsu|草津市
Nagoya|名古屋市
Naha|那覇市
Narita|成田市
Nishitokyo|西東京市
Sagamihara|相模原市
Sakai|堺市
Sendai|仙台市
Shimotsuke|下野市
Yokohama|横浜市
Hodogaya|保土ケ谷区
Kamigyo|上京区
Mihama|美浜区
Midori|緑区
Minami|南区
Naka|中区
Nakahara|中原区
Shimogyo|下京区
Tsuzuki|都筑区
Automotive & transport equipment|自動車・輸送機器
Chemicals & materials|化学・素材
Consulting & IT services|コンサルティング・ITサービス
Consumer goods / FMCG & cosmetics|消費財・日用品・化粧品
Electronics & semiconductors|電子機器・半導体
Energy & utilities|エネルギー・公益事業
Finance & insurance|金融・保険
Games & entertainment|ゲーム・エンタメ
HR & staffing services|人材サービス
IT, software & SaaS|IT・ソフトウェア・SaaS
Logistics & transport services|物流・運輸サービス
Machinery & industrial|機械・産業
Pharma, healthcare & medtech|製薬・ヘルスケア・医療機器
Public sector & education|公共・教育
Real estate & construction|不動産・建設
Retail & e-commerce|小売・EC
Telecom & media|通信・メディア
Travel & hospitality|旅行・ホスピタリティ
HR|人事
IT/operations|IT・運用
customer/CRM|顧客・CRM
e-commerce|EC
finance/accounting|財務・会計
healthcare/clinical|医療・臨床
inventory|在庫
manufacturing/production|製造・生産
marketing/digital|マーケティング・デジタル
procurement|調達
product/usage|製品・利用状況
retail/store|小売・店舗
sales|営業
supply chain/logistics|サプライチェーン・物流
AI and machine learning|AI・機械学習
APIs and system integration|API・システム連携
Accounting and finance certification|会計・財務資格
Accuracy and attention to detail|正確性・細部への配慮
Adaptability and resilience|適応力・回復力
Associate / vocational qualification|短大・専門資格
Automotive|自動車
BI reporting and visualisation|BIレポート・可視化
Bachelor degree|学士号
Business analysis and requirements|業務分析・要件定義
Business and industry systems|業務・業界システム
Business strategy and planning|事業戦略・計画
CRM systems|CRMシステム
Cloud platforms|クラウド基盤
Communication and stakeholder management|コミュニケーション・関係者調整
Consulting|コンサルティング
Consumer goods, fashion and retail|消費財・ファッション・小売
Corporate work experience|企業での実務経験
Data analysis and insight|データ分析・洞察
Data engineering and architecture|データエンジニアリング・設計
Data governance and quality|データ統制・品質
Data modelling|データモデリング
Databases and data warehousing|データベース・DWH
Degree or academic background|学位・学歴
Driving licence|運転免許
E-commerce operations|EC運営
ERP and planning systems|ERP・計画システム
ETL and data pipelines|ETL・データパイプライン
Electronics and semiconductors|電子機器・半導体
Energy and utilities|エネルギー・公益事業
Excel|Excel
Experimentation and optimisation|実験・最適化
Finance, accounting and FP&A|財務・会計・FP&A
Games and entertainment|ゲーム・エンタメ
Google Sheets|Google スプレッドシート
HR and recruitment|人事・採用
High school education|高校卒業
IT certification|IT資格
IT support and operations|ITサポート・運用
Initiative and ownership|主体性・当事者意識
International business experience|国際ビジネス経験
Learning and curiosity|学習意欲・好奇心
Looker / Looker Studio|Looker / Looker Studio
Manufacturing and engineering|製造・エンジニアリング
Marketing and customer analytics|マーケティング・顧客分析
Master degree / MBA|修士号・MBA
Microsoft Office / Microsoft 365|Microsoft Office / Microsoft 365
Organisation and prioritisation|段取り・優先順位付け
People management and leadership|組織管理・リーダーシップ
Pharma, healthcare and life sciences|製薬・医療・生命科学
Power Platform / low-code automation|Power Platform・ローコード自動化
Power Query / Power Pivot|Power Query / Power Pivot
PowerPoint|PowerPoint
Presentation and documentation|プレゼンテーション・文書作成
Problem solving and logical thinking|問題解決・論理的思考
Process improvement and change|業務改善・変革
Procurement and supplier management|調達・サプライヤー管理
Product management|製品管理
Professional certification|専門資格
Project / process certification|プロジェクト・プロセス資格
Project and programme management|プロジェクト・プログラム管理
Python|Python
Qlik|Qlik
R|R
Real estate and construction|不動産・建設
Risk, audit and compliance|リスク・監査・コンプライアンス
SAP|SAP
SQL|SQL
Sales and account management|営業・顧客管理
Salesforce|Salesforce
ServiceNow / Jira / ticketing|ServiceNow・Jira・チケット管理
Software engineering and testing|ソフトウェア開発・テスト
Software programming|プログラミング
Statistics and forecasting|統計・予測
Supply chain, planning and logistics|サプライチェーン・計画・物流
Sustainability and ESG|サステナビリティ・ESG
Tableau|Tableau
Teamwork|チームワーク
Telecommunications|通信
Travel and hospitality|旅行・ホスピタリティ
VBA / macros|VBA・マクロ
Web content and digital advertising tools|Webコンテンツ・デジタル広告ツール
BI & visualisation tool|BI・可視化ツール
ERP / CRM / business system|ERP・CRM・業務システム
analytics method|分析手法
certification|資格
data & programming|データ・プログラミング
domain experience|業界経験
education|学歴
role experience|職種経験
soft skill|ソフトスキル
spreadsheet & office|表計算・オフィス
正社員|正社員
契約社員|契約社員
派遣社員|派遣社員
業務委託|業務委託
パート・アルバイト|パート・アルバイト`;
export const categories=Object.fromEntries(pairs.split('\n').flatMap(s=>{const [k,v]=s.split('|');return [[k,v],[k.replace(/^[a-z]/,c=>c.toUpperCase()),v]]}));
categories['Foreign-affiliated']=categories['gaishikei (foreign-affiliated)'];
export const englishCategories={'正社員':'Permanent','契約社員':'Fixed-term contract','派遣社員':'Temporary / dispatch','業務委託':'Independent contractor','パート・アルバイト':'Part-time'};
export function translateCategory(v,lang){if(v==null||v==='')v='Not stated';return lang==='ja'?(categories[v]??v):(englishCategories[v]??v)}
export function translator(lang,defaults={}){return (key,args={})=>{args={...defaults,...args};let s=ui[lang][key]??ui.en[key]??key;for(const[k,v]of Object.entries(args))s=s.replaceAll(`{${k}}`,v);return s}}
