# Public observations of NeetCode

Fieldwork date: 1 December 2026, Asia/Kolkata. The strongest finding was that a learner could start with a study list or a roadmap topic and arrive at the same exercise with the list context intact. The exercise exposed an editor and switchable examples. Grading and cross-device persistence remained unverified. [Study list](https://neetcode.io/practice/practice/neetcode150) · [Roadmap](https://neetcode.io/roadmap) · [Exercise](https://neetcode.io/problems/duplicate-integer/question?list=neetcode250)

## How to read the evidence

**Exercised** means an ordinary browser action produced the reported change. **Visible** means a control, destination or page state was present. **Publisher claim** describes what the site says a feature does. **Inference** and **proposal** identify our interpretation and design choices. These distinctions also apply to the [feature inventory](feature-inventory.md).

The reverse-engineer-anything browser scenario tool launched Chromium 158 with a fresh, empty profile for each scenario. The default desktop viewport was 1280 × 720. Captures used accessibility trees, step outcomes and sanitized URLs. Two scenarios also recorded request/response metadata during page load and a short settling interval. Public text views supplied additional catalog and pricing evidence. Research used ordinary navigation, filtering, opening a menu and selecting an example. The documents retain observations and source links. Prompts, solutions, lesson bodies, scripts and media are outside the research dataset.

## E1. Home and sign-in

**Visible.** The main navigation linked to courses, practice, roadmap and Versus. Pro and Sign In were separate entry points. Topic previews linked to the roadmap, and company links led to company practice pages. **Exercised.** Selecting Sign In expanded a menu offering Google and GitHub while the home URL stayed the same. The observation ended at the provider menu. Identity exchange, account linking and session management remain unknown. [Home](https://neetcode.io/)

## E2. Finding a problem

**Exercised.** On the 150-problem list, entering `anagram` in the search field produced two matching rows under the same topic, with different difficulty values. The path and query stayed the same. Each row exposed solved and star toggles, a problem link and a solution column. The list also exposed solved/starred filters, difficulty totals, a list selector and a clear-search button. The empty profile showed zero completed. This session did not change any progress records. [Practice list](https://neetcode.io/practice/practice/neetcode150)

## E3. Following a roadmap

**Exercised.** Selecting the Arrays & Hashing topic opened a dismissible sidebar on the roadmap URL. The sidebar contained nine problem rows and the same five column labels as the filtered practice table. An internal exercise link carried `list=neetcode150`. The row also had an external practice link. The graph exposed zoom and reset controls. **Publisher claim.** The roadmap describes a recommended topic order. Whether any dependency is enforced remains unknown. [Roadmap](https://neetcode.io/roadmap) · [Linked exercise](https://neetcode.io/problems/duplicate-integer/question?list=neetcode150)

## E4. Working on an exercise

**Visible.** A public problem presented difficulty, examples, constraints, hints and a complexity target. The surrounding workspace offered question, solution, submission history, discussion and notes destinations, a timer, a language selector, a code editor, case and output views, and distinct Run and Submit buttons. Python was selected. Both execution buttons were disabled in the sampled state. The capture does not establish what enables them. [Exercise](https://neetcode.io/problems/duplicate-integer/question?list=neetcode250)

**Exercised.** The default example textbox contained an array ending in a repeated value. Activating the second case with Enter changed that textbox to a different array on the same URL. A prior pointer attempt at the default viewport timed out with other page elements intercepting the click. This outcome applies to the sampled viewport and capture. No learner code was executed or submitted. **Publisher claim.** The site describes automatic solved marking after completion and advertises browser execution and cloud sync. Verdicts, test visibility, account requirements and persistence rules were outside this sample. [Exercise](https://neetcode.io/problems/duplicate-integer/question?list=neetcode250) · [Practice announcement](https://neetcode.io/practice/review) · [Pro feature descriptions](https://neetcode.io/pro)

## E5. Courses and learning content

**Visible.** The public catalog grouped courses by subject and displayed difficulty and estimated duration on cards. It also listed individually addressable lessons. A public introductory course page showed a sectioned outline, progress at 0/35, a reading progress indicator, a table of contents and a next-lesson control. A reader can see the surrounding sequence while viewing one lesson. The sample stopped on the public introduction. Completion rules, gated lesson delivery and video infrastructure remain unknown. [Course catalog](https://neetcode.io/courses) · [Public course introduction](https://neetcode.io/courses/dsa-for-beginners/0)

## E6. Other paths and access boundaries

**Visible.** The practice sidebar named additional areas including quizzes, company practice, cheatsheets, system design, machine learning, low-level design and databases. The public review table exposed difficulty and aggregate activity. The company page showed a preview and an upgrade prompt. The Pro page presented one-year and lifetime choices. **Publisher claims** included AI help and cross-device code sync. Their quality, implementation, billing flow and entitlement checks remain unknown. [Practice](https://neetcode.io/practice/practice/neetcode150) · [Review](https://neetcode.io/practice/review) · [Company practice](https://neetcode.io/practice/company) · [Pro](https://neetcode.io/pro)

**Visible.** Versus presented a sign-in gate for sending invites. **Publisher claim.** The public description framed play as a race to pass the tests before a friend. No invitations, matches, payments or provider sign-ins took place. [Versus](https://neetcode.io/versus)

## E7. What the browser requested

The observations below come from ordinary page use. The REA transaction views covered all 38 recorded transactions in the practice/search window and all 48 in the exercise-load window, with zero transaction omissions reported. The table selects same-origin responses relevant to those workflows. Paths exclude query strings. Capture included header names. Header values, request/response bodies and credentials were not requested. [Practice capture target](https://neetcode.io/practice/practice/neetcode150) · [Exercise capture target](https://neetcode.io/problems/duplicate-integer/question?list=neetcode250)

| Window | Browser request | Type | Response | Count |
| --- | --- | --- | --- | ---: |
| Practice | `GET /practice/practice/neetcode150` | document | 200 | 1 |
| Practice | `POST /api/callableFunctionHttp` | XHR | 200 | 2 |
| Practice | `POST /api/getProblemListFunctionHttp` | XHR | 200 | 1 |
| Exercise | `GET /problems/duplicate-integer/question` | document | 200 | 1 |
| Exercise | `POST /api/getProblemMetadataFunctionHttp` | XHR | 200 | 1 |
| Exercise | `POST /api/callableFunctionHttp` | XHR | 200 | 1 |

The selected XHR responses arrived during initial navigation. The captured search steps showed a changed result set with no additional same-origin XHR response in that interval. Local filtering is a plausible explanation. Caching and preloaded data could produce the same observation. The exercise window also fetched an editor worker script. Both windows contacted third-party origins including Firebase and analytics services. These facts identify browser dependencies only. Payloads, handler logic, database choice, identity provider configuration, job queues and execution infrastructure remain unknown. The architecture documents define an independent service contract.

### Reproduction notes

Use a new signed-out desktop session, open the linked public route and repeat the action described above. In the network panel, start recording before navigation and filter to Fetch/XHR to compare paths and status codes. Request counts, asset names and totals can change between visits. The following REA parent evidence IDs identify this session's retained captures for a reviewer with access to it. The source links and steps above can also be used independently.

| Capture | REA parent evidence ID |
| --- | --- |
| Home navigation | `ev_1ae48a4412631fb64e199ca528ca9bee05b7a8c354ab43ac40d9c1bf1529479f` |
| Sign-in menu | `ev_f7adfe72dd3964e0515fd324130a832f95a54870a3730d2076de1dfcdd408754` |
| Practice filter + network | `ev_e877e1d3ca9129194d69f14f6a771ff7fe10062da94d20f1ce307d1a933ef739` |
| Open topic | `ev_4ca225dc22a8125a98d7e131d727bf3a76aa13a4ec832e1dc86398041be0ab19` |
| Exercise + network | `ev_88f19561cf5f578ddc0bc3a953763c13bdfacc2d7bede4bdfcdd0b652a776806` |
| Case selection, pointer / keyboard | `ev_87e9603e583c1290896a5447d17583b6178a6c921abe677c6d3b69fc531fce26` / `ev_1171c686b8e0a24c6b839822e319814e2a8f3cc88d551ea6ef456a551c2d5e06` |
| Public course introduction | `ev_80879f97ac8e96b492e5394e5ebc2b5cc871fef2afe381871e90a72f0b75f986` |
| Versus landing | `ev_bd61f58bb810e82012f57d0f786e5e700fab8b2d8ad2eaef09e654fde9a00738` |
