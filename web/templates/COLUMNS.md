# Bring your own data

UTF-8 CSV, with or without BOM. Upload both files. Data stays in browser memory. Blank optional cells become null and display as not stated. Enum values are case-insensitive and normalised on load. List cells use semicolons. Legacy pbi_duty / pbi_direct_duty headers are accepted as aliases for focus_duty / focus_direct_duty. Choose a keyword or occupation subject before loading; occupation surveys hide tool-duty controls. key and either prefecture, location_assumed_city or location are required; all other posting columns are optional. Missing actual location is excluded in stated-only mode. Salary values are millions of JPY per year. Original source links must use http(s).

## postings_template.csv

| Column | Type | Required | Allowed values |
|---|---|---|---|
| key | string | yes | free text |
| site | string | no | free text |
| url | string | no | free text |
| title | string | no | free text |
| company_clean | string | no | free text |
| client_named | string | no | free text |
| location_actual_city | string | no | free text |
| location_actual_ward | string | no | free text |
| location_assumed_city | string | no | free text |
| location_assumed_ward | string | no | free text |
| prefecture | string | no | Hokkaido; Aomori; Iwate; Miyagi; Akita; Yamagata; Fukushima; Ibaraki; Tochigi; Gunma; Saitama; Chiba; Tokyo; Kanagawa; Niigata; Toyama; Ishikawa; Fukui; Yamanashi; Nagano; Gifu; Shizuoka; Aichi; Mie; Shiga; Kyoto; Osaka; Hyogo; Nara; Wakayama; Tottori; Shimane; Okayama; Hiroshima; Yamaguchi; Tokushima; Kagawa; Ehime; Kochi; Fukuoka; Saga; Nagasaki; Kumamoto; Oita; Miyazaki; Kagoshima; Okinawa |
| region | string | no | Hokkaido; Tohoku; Kanto; Chubu; Kinki; Chugoku; Shikoku; Kyushu-Okinawa |
| metro_area | string | no | free text |
| location_basis | string | no | Agency office assumed; Client HQ assumed; Client research; Employer HQ assumed; Jd clue; Remote; Stated |
| transfer_risk | string | no | High-risk; No; Possible |
| employment_type_jp | string | no | パート・アルバイト; 契約社員; 業務委託; 正社員; 派遣社員 |
| employment_type_basis | string | no | Assumed worst; Inferred; Stated |
| employment_source | string | no | Direct (company); Haken / agency |
| employment_source_basis | string | no | Assumed worst; Inferred; Stated |
| workplace_owner | string | no | Company; Haken / agency |
| role_family | string | no | BI developer / BI engineer; Business analyst / process; Consultant; Data analyst; Data engineer; FP&A / finance analyst; IT / PMO / other; Marketing / ecommerce analyst; Other; Sales / ops support; Supply chain / demand planning |
| company_origin | string | no | Foreign-affiliated; Japanese; Unknown |
| work_model | string | no | Client projects; Dispatch; In-house |
| work_model_basis | string | no | Assumed worst; Stated/inferred |
| focus_duty | string | no | Core; Listed duty; Nice-to-have only; Requirement only |
| focus_direct_duty | string | no | No; Yes |
| industry | string | no | Automotive & transport equipment; Chemicals & materials; Consulting & IT services; Consumer goods / FMCG & cosmetics; Electronics & semiconductors; Energy & utilities; Finance & insurance; Games & entertainment; HR & staffing services; IT, software & SaaS; Logistics & transport services; Machinery & industrial; Not stated; Other; Pharma, healthcare & medtech; Public sector & education; Real estate & construction; Retail & e-commerce; Telecom & media; Travel & hospitality |
| data_domain_clean | list (semicolon separated) | no | Customer/CRM; E-commerce; Finance/accounting; HR; Healthcare/clinical; IT/operations; Inventory; Manufacturing/production; Marketing/digital; Not stated; Other; Procurement; Product/usage; Retail/store; Sales; Supply chain/logistics |
| seniority_clean | string | no | Junior; Manager+; Mid; Not stated; Senior |
| years_min | number | no | free text |
| years_bucket | string | no | 1-2; 3-4; 5+; <1; Not stated |
| education | string | no | Associate / vocational; Bachelor; High school; Master; Not stated |
| jp_level | string | no | Basic; Business; Conversational; Fluent; Native; None required; Not stated |
| jlpt_required | string | no | N1; N2; N3; Not stated |
| en_level | string | no | Basic; Business; Conversational; Fluent; Native; None required; Not stated |
| toeic_required | string | no | 0-470; 475-730; 735-860; 865+; Not stated |
| other_languages | list (semicolon separated) | no | Arabic; Chinese; Dutch; French; German; Italian; Korean; None; Turkish |
| salary_min_m | number | no | free text |
| salary_max_m | number | no | free text |
| salary_band | string | no | free text |
| work_style | string | no | Hybrid; Not stated; On-site; Remote |
| location_code | string | no | free text |
| location_actual_code | string | no | free text |
| location_assumed_code | string | no | free text |

## posting_skills_template.csv

| Column | Type | Required | Allowed values |
|---|---|---|---|
| posting_key | string | yes | free text |
| kind | string | yes | Must; Welcome |
| skill | string | yes | AI and machine learning; APIs and system integration; Accounting and finance certification; Accuracy and attention to detail; Adaptability and resilience; Associate / vocational qualification; Automotive; BI reporting and visualisation; Bachelor degree; Business analysis and requirements; Business and industry systems; Business strategy and planning; CRM systems; Cloud platforms; Communication and stakeholder management; Consulting; Consumer goods, fashion and retail; Corporate work experience; Data analysis and insight; Data engineering and architecture; Data governance and quality; Data modelling; Databases and data warehousing; Degree or academic background; Driving licence; E-commerce operations; ERP and planning systems; ETL and data pipelines; Electronics and semiconductors; Energy and utilities; Excel; Experimentation and optimisation; Finance, accounting and FP&A; Games and entertainment; Google Sheets; HR and recruitment; High school education; IT certification; IT support and operations; Initiative and ownership; International business experience; Learning and curiosity; Looker / Looker Studio; Manufacturing and engineering; Marketing and customer analytics; Master degree / MBA; Microsoft Office / Microsoft 365; Organisation and prioritisation; People management and leadership; Pharma, healthcare and life sciences; Power BI; Power Platform / low-code automation; Power Query / Power Pivot; PowerPoint; Presentation and documentation; Problem solving and logical thinking; Process improvement and change; Procurement and supplier management; Product management; Professional certification; Project / process certification; Project and programme management; Python; Qlik; R; Real estate and construction; Risk, audit and compliance; SAP; SQL; Sales and account management; Salesforce; ServiceNow / Jira / ticketing; Software engineering and testing; Software programming; Statistics and forecasting; Supply chain, planning and logistics; Sustainability and ESG; Tableau; Teamwork; Telecommunications; Travel and hospitality; VBA / macros; Web content and digital advertising tools; other |
| skill_category | string | no | Analytics method; BI & visualisation tool; Certification; Data & programming; Domain experience; ERP / CRM / business system; Education; Other; Role experience; Soft skill; Spreadsheet & office |

Geographic values: municipalities.json and metro-names.json. Municipality codes determine metro membership; wards for all 16 core cities. The national lookup is loaded on demand for imports. Prefecture-only locations in partially covered prefectures stay unplaced in Metro view. Canonical skill vocabulary comes from the reviewed maps.
