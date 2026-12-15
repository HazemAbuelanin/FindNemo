/* find_nemo — read a CV (PDF, Word .docx, text, Markdown or JSON Resume) and turn it into a profile.
 * Everything runs locally: in the browser (window.NemoCV) or in Node for tests (globalThis.NemoCV).
 * The file itself is never uploaded or stored; only the profile you review and save is kept.
 * PDF reading uses pdf.js, loaded on first use from a CDN. */
(function (root) {
  const M = () => root.NemoMatch;

  // Skills and tools we look for, written the way they should be shown. Matching ignores case and spacing ("ROS2" = "ROS 2").
  const SKILLS = [
    // languages
    'Python', 'C++', 'C#', 'Java', 'JavaScript', 'TypeScript', 'Golang', 'Rust', 'Kotlin', 'Swift', 'Scala', 'MATLAB', 'Julia', 'SQL', 'Bash', 'Dart', 'PHP', 'Ruby', 'Verilog', 'VHDL', 'SystemVerilog', 'CUDA', 'OpenCL', 'Assembly', 'Embedded C', 'Lua', 'Haskell', 'Elixir', 'Perl', 'Fortran', 'Solidity',
    // ML / AI
    'Machine Learning', 'Deep Learning', 'Computer Vision', 'NLP', 'Natural Language Processing', 'LLM', 'Large Language Models', 'Generative AI', 'RAG', 'Prompt Engineering', 'Fine-tuning', 'LoRA', 'Transformers', 'Diffusion Models', 'Reinforcement Learning', 'Imitation Learning', 'RLHF', 'Speech Recognition', 'Text to Speech', 'Recommender Systems', 'Time Series', 'Anomaly Detection', 'Object Detection', 'Image Segmentation', 'Pose Estimation', 'OCR', 'Multimodal', 'AI Agents', 'Agentic AI', 'MLOps', 'Model Deployment', 'Model Optimization', 'Quantization', 'Distributed Training', 'Feature Engineering', 'Statistics', 'Data Science', 'Data Analysis', 'Data Engineering', 'Data Visualization', 'A/B Testing', 'Bayesian Inference',
    'PyTorch', 'TensorFlow', 'Keras', 'JAX', 'scikit-learn', 'XGBoost', 'LightGBM', 'Hugging Face', 'LangChain', 'LlamaIndex', 'OpenCV', 'ONNX', 'TensorRT', 'OpenVINO', 'TFLite', 'vLLM', 'Triton', 'MLflow', 'Weights & Biases', 'Kubeflow', 'Ray', 'Spark', 'PySpark', 'Hadoop', 'Kafka', 'Airflow', 'dbt', 'Pandas', 'NumPy', 'SciPy', 'Polars', 'YOLO', 'Detectron2', 'MediaPipe', 'Open3D', 'PCL', 'spaCy', 'NLTK', 'Whisper', 'OpenAI API', 'Vector Databases', 'FAISS', 'Pinecone', 'Elasticsearch',
    // robotics / embedded / hardware
    'Robotics', 'ROS', 'ROS 2', 'MoveIt', 'Nav2', 'Gazebo', 'Isaac Sim', 'MuJoCo', 'Webots', 'CARLA', 'PyBullet', 'Autoware', 'Apollo', 'SLAM', 'Visual SLAM', 'Localization', 'Mapping', 'Sensor Fusion', 'State Estimation', 'Kalman Filter', 'Particle Filter', 'Motion Planning', 'Path Planning', 'Trajectory Optimization', 'MPC', 'Control Systems', 'PID', 'Kinematics', 'Dynamics', 'Manipulation', 'Grasping', 'Locomotion', 'Humanoid', 'Legged Robots', 'Mobile Robots', 'Drones', 'UAV', 'Autonomous Driving', 'ADAS', 'Perception', 'LiDAR', 'Radar', 'Point Cloud', 'Stereo Vision', 'Camera Calibration', '3D Vision', 'Simulation', 'Digital Twin',
    'Embedded Systems', 'Embedded Linux', 'Firmware', 'RTOS', 'FreeRTOS', 'Zephyr', 'Microcontrollers', 'STM32', 'ARM Cortex', 'ESP32', 'Arduino', 'Raspberry Pi', 'Jetson', 'FPGA', 'ASIC', 'RTL', 'SoC', 'PCB Design', 'Altium', 'KiCad', 'Circuit Design', 'Power Electronics', 'Motor Control', 'CAN', 'CAN bus', 'AUTOSAR', 'Modbus', 'I2C', 'SPI', 'UART', 'EtherCAT', 'PLC', 'SCADA', 'Industrial Automation', 'Mechatronics', 'SolidWorks', 'CATIA', 'Fusion 360', 'AutoCAD', 'ANSYS', 'Simulink', 'LabVIEW', 'Device Drivers', 'Linux Kernel', 'Yocto',
    // software / web / mobile
    'Software Engineering', 'Backend', 'Frontend', 'Full Stack', 'Microservices', 'REST APIs', 'GraphQL', 'gRPC', 'System Design', 'Distributed Systems', 'Concurrency', 'Multithreading', 'Design Patterns', 'Object-Oriented Programming', 'Data Structures', 'Algorithms', 'Unit Testing', 'Test Automation', 'TDD',
    'React', 'Next.js', 'Vue', 'Angular', 'Svelte', 'Node.js', 'Express', 'NestJS', 'Django', 'Flask', 'FastAPI', 'Spring Boot', '.NET', 'ASP.NET', 'Laravel', 'Ruby on Rails', 'HTML', 'CSS', 'Tailwind', 'Redux', 'WebGL', 'Three.js', 'Qt',
    'Android', 'iOS', 'Flutter', 'React Native', 'SwiftUI', 'Jetpack Compose', 'Unity', 'Unreal Engine', 'Game Development', 'AR/VR',
    // data stores / cloud / devops / security
    'PostgreSQL', 'MySQL', 'MongoDB', 'Redis', 'SQLite', 'Cassandra', 'DynamoDB', 'BigQuery', 'Snowflake', 'Databricks', 'ClickHouse', 'Neo4j',
    'AWS', 'Azure', 'GCP', 'Google Cloud', 'Docker', 'Kubernetes', 'Terraform', 'Ansible', 'Helm', 'CI/CD', 'GitHub Actions', 'Jenkins', 'GitLab CI', 'Linux', 'Git', 'Prometheus', 'Grafana', 'Serverless', 'Nginx', 'DevOps', 'SRE', 'Networking', 'Cybersecurity', 'Penetration Testing', 'Cryptography', 'Blockchain', 'HPC', 'MPI', 'OpenMP',
    // product / design / analytics
    'Product Management', 'Agile', 'Scrum', 'Jira', 'Figma', 'UX Research', 'UI Design', 'Tableau', 'Power BI', 'Looker', 'Excel', 'Technical Writing',
  ];
  const ROLE_NOUN = 'Engineer|Developer|Scientist|Researcher|Analyst|Architect|Designer|Consultant|Specialist|Programmer|Technologist|Roboticist';
  const SENIORITY = /^(senior|junior|lead|staff|principal|chief|head|sr\.?|jr\.?|associate|assistant|graduate|trainee|intern|working|student|former|certified|aspiring|a|an|the|as|and|of)$/i;
  const NOT_ROLE_WORD = /^(january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sep|sept|oct|nov|dec|present|current|university|faculty|department|company|inc|ltd|llc|gmbh)$/i;
  const SECTION = [
    ['exp', /^(work |professional |relevant |industry )?(experience|employment( history)?|work history|career( history)?|positions?)$/i],
    ['edu', /^(education|academic (background|qualifications)|qualifications|degrees?)$/i],
    ['skills', /^((technical |core |key |hard )?(skills|competencies|expertise)|skills (&|and) (tools|technologies)|technologies|tools|tech stack|toolbox)$/i],
    ['proj', /^((selected |personal |academic |key )?projects)$/i],
    ['summary', /^(summary|professional summary|profile|about( me)?|objective|career objective)$/i],
    ['other', /^(certifications?|courses|licenses|publications|awards|honou?rs|languages|interests|hobbies|volunteer(ing)?|references|activities|leadership|achievements|extracurricular( activities)?)$/i],
  ];
  // International dialling codes (a phone number is often the only hint of where you live)
  const DIAL = [['+20', 'Egypt'], ['+966', 'Saudi Arabia'], ['+971', 'UAE'], ['+974', 'Qatar'], ['+965', 'Kuwait'], ['+973', 'Bahrain'], ['+968', 'Oman'], ['+962', 'Jordan'], ['+961', 'Lebanon'], ['+212', 'Morocco'], ['+216', 'Tunisia'], ['+213', 'Algeria'], ['+90', 'Turkey'], ['+972', 'Israel'], ['+92', 'Pakistan'], ['+234', 'Nigeria'], ['+254', 'Kenya'], ['+27', 'South Africa'], ['+44', 'United Kingdom'], ['+49', 'Germany'], ['+33', 'France'], ['+31', 'Netherlands'], ['+41', 'Switzerland'], ['+46', 'Sweden'], ['+34', 'Spain'], ['+39', 'Italy'], ['+48', 'Poland'], ['+353', 'Ireland'], ['+45', 'Denmark'], ['+47', 'Norway'], ['+358', 'Finland'], ['+43', 'Austria'], ['+32', 'Belgium'], ['+351', 'Portugal'], ['+420', 'Czechia'], ['+91', 'India'], ['+86', 'China'], ['+81', 'Japan'], ['+82', 'South Korea'], ['+886', 'Taiwan'], ['+65', 'Singapore'], ['+852', 'Hong Kong'], ['+61', 'Australia'], ['+64', 'New Zealand'], ['+55', 'Brazil'], ['+52', 'Mexico'], ['+54', 'Argentina']]
    .sort((a, b) => b[0].length - a[0].length);
  const ROLE_FROM_FOCUS = { 'LLMs & Generative AI': 'Machine Learning Engineer', 'Computer Vision': 'Computer Vision Engineer', 'NLP & Speech': 'NLP Engineer', 'Robotics Software & ROS': 'Robotics Software Engineer', 'Perception, SLAM & Sensor Fusion': 'Perception Engineer', 'Motion Planning & Controls': 'Controls Engineer', 'Autonomous Driving & ADAS': 'Autonomous Driving Engineer', 'Embedded & Firmware': 'Embedded Software Engineer', 'ML Infrastructure & MLOps': 'MLOps Engineer', 'Data Science & Analytics': 'Data Scientist', 'Chip Design (ASIC/FPGA)': 'FPGA Engineer', 'Robot Learning & VLA': 'Robot Learning Engineer', 'GPU, CUDA & HPC': 'GPU Software Engineer' };

  const clean = (t) => String(t || '').replace(/\r/g, '').replace(/[   ]/g, ' ').replace(/[•●▪■◆►✓✔]/g, '\n• ').replace(/[ \t]+/g, ' ').replace(/\n\s*\n\s*\n+/g, '\n\n').trim();
  const titleCase = (s) => s.replace(/\w\S*/g, (w) => (w.length <= 3 && w === w.toUpperCase() ? w : w[0].toUpperCase() + w.slice(1)));
  const count = (re, text) => (text.match(new RegExp(re.source, re.flags.includes('g') ? re.flags : re.flags + 'g')) || []).length;

  function splitSections(text) {
    const out = { head: [], exp: [], edu: [], skills: [], proj: [], summary: [], other: [] }; let cur = 'head';
    for (const raw of text.split('\n')) {
      const line = raw.trim(); const bare = line.replace(/[:|#*_=\-–—]+$/g, '').replace(/^[#*_\s]+/, '').trim();
      if (bare && bare.length <= 40) { const hit = SECTION.find(([, re]) => re.test(bare)); if (hit) { cur = hit[0]; continue; } }
      out[cur].push(line);
    }
    return Object.fromEntries(Object.entries(out).map(([k, v]) => [k, v.join('\n')]));
  }

  const MONTHS = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };
  const DATE = '(?:(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\\.?\\s*|(\\d{1,2})[/.-])?((?:19|20)\\d{2})';
  const RANGE = new RegExp(DATE + '\\s*(?:-|–|—|to|until|till)\\s*(?:' + DATE + '|(present|current|now|today|ongoing|date))', 'gi');
  // Years of work: an explicit "5+ years of experience" wins; otherwise the date ranges under Experience, merged so overlaps count once.
  function yearsOfExperience(sec, all, now) {
    const explicit = [...all.matchAll(/(\d{1,2})\+?\s*(?:years?|yrs?)\s+(?:of\s+)?(?:professional\s+|industry\s+|hands-on\s+|work\s+|relevant\s+)?experience/gi)].map((m) => +m[1]).filter((n) => n < 45);
    if (explicit.length) return { years: Math.max(...explicit), how: 'stated in the CV' };
    const src = sec.exp || '';
    if (!src.trim()) return { years: null, how: '' };
    const spans = [];
    for (const m of src.matchAll(RANGE)) {
      const mo = (name, num) => (name ? MONTHS[name.toLowerCase().slice(0, 3)] : num ? Math.max(0, Math.min(11, +num - 1)) : 0);
      const a = new Date(+m[3], mo(m[1], m[2])).getTime();
      const b = m[7] ? now : new Date(+m[6], mo(m[4], m[5]) + (m[4] || m[5] ? 1 : 12)).getTime();
      if (b > a && a > now - 45 * 31536e6) spans.push([a, Math.min(b, now)]);
    }
    if (!spans.length) return { years: null, how: '' };
    spans.sort((x, y) => x[0] - y[0]);
    let total = 0, [s, e] = spans[0];
    for (const [a, b] of spans.slice(1)) { if (a <= e) e = Math.max(e, b); else { total += e - s; [s, e] = [a, b]; } }
    total += e - s;
    return { years: Math.round((total / 31536e6) * 10) / 10, how: 'from the dates under Experience' };
  }
  function levelsFor(years, text) {
    const student = /\b(expected (graduation|to graduate)|undergraduate student|bachelor'?s? student|class of 20\d\d|currently (studying|pursuing)|final[- ]year)\b/i.test(text);
    if (years == null) return student ? ['Intern', 'Entry / new grad'] : [];
    if (years < 1) return student ? ['Intern', 'Entry / new grad'] : ['Entry / new grad'];
    if (years < 2.5) return ['Entry / new grad', 'Mid'];
    if (years < 4.5) return ['Mid'];
    if (years < 8) return ['Mid', 'Senior'];
    return ['Senior', 'Staff / principal'];
  }

  function detectRoles(sec, all, focus) {
    const scores = new Map();
    const add = (raw, w) => {
      let words = raw.replace(/\s+/g, ' ').trim().split(' ');
      while (words.length && (SENIORITY.test(words[0]) || NOT_ROLE_WORD.test(words[0]))) words.shift();
      if (words.length < 2 || words.length > 5 || words.some((x) => NOT_ROLE_WORD.test(x))) return;
      const role = titleCase(words.join(' ').replace(/\bEngineering\b/, 'Engineer'));
      scores.set(role, (scores.get(role) || 0) + w);
    };
    const re = new RegExp(`((?:(?:[A-Z][A-Za-z+#/&.-]*|AI|ML|ROS|C\\+\\+|3D)[ \\t]+){1,4})(${ROLE_NOUN})s?\\b`, 'g');
    const scan = (text, w) => { for (const m of String(text || '').matchAll(re)) add(m[1] + m[2], w); };
    scan(sec.head, 3); scan(sec.summary, 2); scan(sec.exp, 1.5); scan(sec.proj, 0.5);
    if (!scores.size) scan(titleCase(all.toLowerCase()), 1); // CVs written in capitals
    let roles = [...scores.entries()].sort((a, b) => b[1] - a[1]).map(([r]) => r);
    // "Software Engineer" is less useful than "Robotics Software Engineer" when both are there
    roles = roles.filter((r, i) => !roles.some((o, j) => j !== i && o.length > r.length && o.toLowerCase().endsWith(r.toLowerCase()) && scores.get(o) >= scores.get(r) * 0.5));
    for (const f of focus) if (roles.length < 3 && ROLE_FROM_FOCUS[f] && !roles.includes(ROLE_FROM_FOCUS[f])) roles.push(ROLE_FROM_FOCUS[f]);
    return roles.slice(0, 5);
  }

  function detectHome(sec, all) {
    const head = sec.head.split('\n').slice(0, 14).join('\n');
    const C = M().COUNTRIES;
    const pick = (text) => { let best = null; for (const c of C) { const n = count(c.re, text); if (n && (!best || n > best.n)) best = { c, n }; } return best?.c || null; };
    let c = pick(head), how = 'from the contact details';
    if (!c) { const ph = (all.match(/\+\d{1,3}[\s\d()-]{6,}/) || [''])[0].replace(/[^\d+]/g, ''); const d = ph && DIAL.find(([code]) => ph.startsWith(code)); if (d) { c = M().countryByName(d[1]); how = 'from the phone number'; } }
    if (!c) { c = pick(sec.exp.split('\n').slice(0, 12).join('\n')); how = 'from your most recent job'; }
    if (!c) return { country: '', cities: [], how: '' };
    const cities = [...new Set([...head.matchAll(new RegExp(c.re.source, 'gi'))].map((m) => titleCase(m[0].toLowerCase())).filter((x) => x.toLowerCase() !== c.name.toLowerCase() && x.length > 3))].slice(0, 3);
    return { country: c.name, cities, how };
  }

  function detectName(sec) {
    for (const line of sec.head.split('\n').slice(0, 5)) {
      const l = line.replace(/^#+\s*/, '').trim();
      if (/^[A-Za-zÀ-ÿ'.-]+(\s+[A-Za-zÀ-ÿ'.-]+){1,3}$/.test(l) && l.length <= 40 && !new RegExp(`\\b(${ROLE_NOUN}|curriculum|resume|cv)\\b`, 'i').test(l)) return titleCase(l.toLowerCase());
    }
    return '';
  }
  function detectHeadline(sec, name) {
    for (const line of sec.head.split('\n').slice(0, 8)) {
      const l = line.replace(/^#+\s*/, '').trim();
      if (!l || l.toLowerCase() === name.toLowerCase() || /@|https?:|www\.|\+?\d[\d\s()-]{7,}/.test(l)) continue;
      if (l.length <= 110 && new RegExp(`\\b(${ROLE_NOUN}|Engineering|Developer|Student|Graduate|Researcher)\\b`, 'i').test(l)) return l;
    }
    return '';
  }

  /** Turn CV text into a profile (plus notes on how each part was found). focusRules: [[name, regex], …] from the app. */
  function extractProfile(input, { focusRules = [], now = Date.now() } = {}) {
    const text = clean(input);
    if (text.length < 80) throw new Error('There is too little text to read. If this is a scanned PDF, paste the text instead.');
    const sec = splitSections(text);
    // skills: count every mention; the Skills section counts double
    const scored = [];
    for (const s of SKILLS) {
      const re = M().termRe(s); const n = count(re, text) + count(re, sec.skills);
      if (n) scored.push([s, n]);
    }
    scored.sort((a, b) => b[1] - a[1]);
    let skills = scored.map(([s]) => s);
    // keep the more specific of overlapping names ("ROS 2" over "ROS", "Embedded Linux" over "Linux")
    skills = skills.filter((s) => !skills.some((o) => o !== s && o.length > s.length && M().termRe(s).test(o) && count(M().termRe(o), text) >= count(M().termRe(s), text)));
    skills = skills.slice(0, 28);
    const focus = focusRules.map(([name, re]) => [name, count(re, text) + count(re, sec.skills)]).filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([n]) => n);
    const F = M().FIELD_RE;
    const fields = ['ai', 'robotics'].filter((f) => count(F[f], text) >= 3);
    const exp = yearsOfExperience(sec, text, now);
    const home = detectHome(sec, text);
    const name = detectName(sec);
    const roles = detectRoles(sec, text, focus);
    const profile = {
      name, headline: detectHeadline(sec, name), roles, years: exp.years,
      skills, focus, fields, levels: levelsFor(exp.years, text), sectors: [], exclude: [],
      home: { country: home.country, cities: home.cities }, places: home.country ? ['home', 'remote'] : ['anywhere'], searches: [],
    };
    const notes = {
      roles: roles.length ? 'job titles found in your CV' : 'none found: add the titles you want',
      years: exp.years != null ? `${exp.years} years, ${exp.how}` : 'not found: pick your levels below',
      home: home.country ? `${home.country}, ${home.how}` : 'not found: choose your country',
      skills: `${skills.length} recognised skills`, focus: `${focus.length} focus areas`,
    };
    return { profile, notes, chars: text.length };
  }

  // ---------- file readers (browser) ----------
  const PDFJS = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/';
  async function readPdf(buf) {
    let pdfjs;
    try { pdfjs = await import(PDFJS + 'pdf.min.mjs'); pdfjs.GlobalWorkerOptions.workerSrc = PDFJS + 'pdf.worker.min.mjs'; }
    catch { throw new Error('Could not load the PDF reader (it is downloaded the first time and needs internet). Paste the text of your CV instead.'); }
    const doc = await pdfjs.getDocument({ data: new Uint8Array(buf), isEvalSupported: false }).promise;
    const pages = [];
    for (let i = 1; i <= Math.min(doc.numPages, 12); i++) {
      const tc = await (await doc.getPage(i)).getTextContent();
      let out = '', lastY = null;
      for (const it of tc.items) {
        const y = it.transform ? Math.round(it.transform[5]) : lastY;
        if (lastY !== null && y !== null && Math.abs(y - lastY) > 2 && !out.endsWith('\n')) out += '\n';
        out += it.str; if (it.hasEOL) out += '\n'; else if (it.str && !/\s$/.test(it.str)) out += ' ';
        lastY = y;
      }
      pages.push(out);
    }
    return pages.join('\n\n');
  }
  // .docx is a zip: find word/document.xml in the central directory and inflate it.
  async function readDocx(buf) {
    const u8 = new Uint8Array(buf); const dv = new DataView(buf);
    let eocd = -1; for (let i = u8.length - 22; i >= Math.max(0, u8.length - 70000); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    if (eocd < 0) throw new Error('This does not look like a Word (.docx) file.');
    let p = dv.getUint32(eocd + 16, true); const n = dv.getUint16(eocd + 10, true);
    for (let k = 0; k < n; k++) {
      const method = dv.getUint16(p + 10, true), size = dv.getUint32(p + 20, true), nameLen = dv.getUint16(p + 28, true), extra = dv.getUint16(p + 30, true), cmt = dv.getUint16(p + 32, true), off = dv.getUint32(p + 42, true);
      const name = new TextDecoder().decode(u8.slice(p + 46, p + 46 + nameLen));
      if (name === 'word/document.xml') {
        const start = off + 30 + dv.getUint16(off + 26, true) + dv.getUint16(off + 28, true);
        const data = u8.slice(start, start + size);
        const xml = method === 0 ? new TextDecoder().decode(data) : await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
        return xml.replace(/<w:tab\/>/g, '\t').replace(/<w:br[^>]*\/>/g, '\n').replace(/<\/w:p>/g, '\n').replace(/<[^>]+>/g, '')
          .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
      }
      p += 46 + nameLen + extra + cmt;
    }
    throw new Error('No document text found in this Word file.');
  }
  // JSON Resume (jsonresume.org) → CV-like text, so the same reader handles it
  function jsonResumeText(j) {
    const b = j.basics || {}; const loc = b.location || {};
    return [b.name, b.label, [loc.city, loc.region, loc.countryCode].filter(Boolean).join(', '), b.phone, '', 'Summary', b.summary || '', '',
      'Experience', ...(j.work || []).map((w) => `${w.position || ''} at ${w.name || w.company || ''} ${w.startDate || ''} - ${w.endDate || 'present'}\n${w.summary || ''}\n${(w.highlights || []).join('\n')}`), '',
      'Education', ...(j.education || []).map((e) => `${e.studyType || ''} ${e.area || ''}, ${e.institution || ''} ${e.startDate || ''} - ${e.endDate || ''}`), '',
      'Skills', ...(j.skills || []).map((s) => [s.name, ...(s.keywords || [])].join(', ')), '',
      'Projects', ...(j.projects || []).map((p) => `${p.name || ''}: ${p.description || ''} ${(p.keywords || []).join(', ')}`)].join('\n');
  }
  async function readFile(file) {
    const name = (file.name || '').toLowerCase();
    if (file.size > 15e6) throw new Error('That file is larger than 15 MB.');
    if (name.endsWith('.pdf') || file.type === 'application/pdf') return readPdf(await file.arrayBuffer());
    if (name.endsWith('.docx')) return readDocx(await file.arrayBuffer());
    if (name.endsWith('.doc')) throw new Error('Old .doc files cannot be read. Save it as .docx or PDF, or paste the text.');
    const t = await file.text();
    if (name.endsWith('.json')) { try { return jsonResumeText(JSON.parse(t)); } catch { throw new Error('This JSON file is not a JSON Resume.'); } }
    return t;
  }

  root.NemoCV = { SKILLS, extractProfile, readFile, splitSections, jsonResumeText };
})(typeof window !== 'undefined' ? window : globalThis);
