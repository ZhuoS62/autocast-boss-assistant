const TECHNICAL_KEYWORDS = Object.freeze([
  ["Python", /(?<![a-z])python(?![a-z])/i],
  ["Java", /(?<![a-z])java(?![a-z])/i],
  ["JavaScript", /(?<![a-z])javascript(?![a-z])/i],
  ["TypeScript", /(?<![a-z])typescript(?![a-z])/i],
  ["C++", /(?<![a-z])c\+\+(?![a-z])/i],
  ["C#", /(?<![a-z])c#(?![a-z])/i],
  ["Go", /(?<![a-z])(?:golang|go)(?![a-z])/i],
  ["Agent", /(?<![a-z])agents?(?![a-z])|智能体/i],
  ["Multi-Agent", /(?<![a-z])multi[- ]?agents?(?![a-z])|多智能体/i],
  ["LangChain", /(?<![a-z])langchain(?![a-z])/i],
  ["LangGraph", /(?<![a-z])langgraph(?![a-z])/i],
  ["LlamaIndex", /(?<![a-z])llamaindex(?![a-z])/i],
  ["RAG", /(?<![a-z])rag(?![a-z])|检索增强(?:生成)?/i],
  ["MCP", /(?<![a-z])mcp(?![a-z])/i],
  ["Function Calling", /(?<![a-z])function\s*calling(?![a-z])|函数调用/i],
  ["Tool Calling", /(?<![a-z])tool\s*calling(?![a-z])|工具调用/i],
  ["FastAPI", /(?<![a-z])fastapi(?![a-z])/i],
  ["Flask", /(?<![a-z])flask(?![a-z])/i],
  ["Django", /(?<![a-z])django(?![a-z])/i],
  ["PyTorch", /(?<![a-z])pytorch(?![a-z])/i],
  ["TensorFlow", /(?<![a-z])tensorflow(?![a-z])/i],
  ["Transformers", /(?<![a-z])transformers(?![a-z])/i],
  ["vLLM", /(?<![a-z])vllm(?![a-z])/i],
  ["Ollama", /(?<![a-z])ollama(?![a-z])/i],
  ["Prompt", /(?<![a-z])prompt(?:s|ing)?(?![a-z])|提示词/i],
  ["Embedding", /(?<![a-z])embeddings?(?![a-z])|向量嵌入/i],
  ["Rerank", /(?<![a-z])rerank(?:er|ing)?(?![a-z])|重排序/i],
  ["LoRA", /(?<![a-z])lora(?![a-z])/i],
  ["QLoRA", /(?<![a-z])qlora(?![a-z])/i],
  ["Milvus", /(?<![a-z])milvus(?![a-z])/i],
  ["Qdrant", /(?<![a-z])qdrant(?![a-z])/i],
  ["Chroma", /(?<![a-z])chroma(?:db)?(?![a-z])/i],
  ["FAISS", /(?<![a-z])faiss(?![a-z])/i],
  ["Elasticsearch", /(?<![a-z])elasticsearch(?![a-z])/i],
  ["Redis", /(?<![a-z])redis(?![a-z])/i],
  ["MySQL", /(?<![a-z])mysql(?![a-z])/i],
  ["PostgreSQL", /(?<![a-z])postgres(?:ql)?(?![a-z])/i],
  ["SQLite", /(?<![a-z])sqlite(?![a-z])/i],
  ["SQL", /(?<![a-z])sql(?![a-z])/i],
  ["Docker", /(?<![a-z])docker(?![a-z])/i],
  ["Kubernetes", /(?<![a-z])(?:kubernetes|k8s)(?![a-z])/i],
  ["Linux", /(?<![a-z])linux(?![a-z])/i],
  ["Git", /(?<![a-z])git(?![a-z])/i],
  ["Node.js", /(?<![a-z])node(?:\.js|js)(?![a-z])/i],
  ["Spring Boot", /(?<![a-z])spring\s*boot(?![a-z])/i],
  ["React", /(?<![a-z])react(?![a-z])/i],
  ["Vue", /(?<![a-z])vue(?:\.js)?(?![a-z])/i],
  ["LLM", /(?<![a-z])llms?(?![a-z])|大(?:语言)?模型/i]
]);
const MATCH_SKILL_GROUPS = Object.freeze([
  { key: "python", terms: ["python"], weight: 1.4 },
  { key: "agent", terms: ["agent", "智能体"], weight: 1.4 },
  { key: "langchain", terms: ["langchain"], weight: 1 },
  { key: "langgraph", terms: ["langgraph"], weight: 1.1 },
  { key: "rag", terms: ["rag", "检索增强生成", "知识库"], weight: 1.1 },
  {
    key: "vector_database",
    terms: ["向量数据库", "milvus", "qdrant", "chroma", "faiss"],
    weight: 0.8
  },
  {
    key: "tool_calling",
    terms: ["function calling", "tool calling", "工具调用", "mcp"],
    weight: 1
  },
  { key: "workflow", terms: ["工作流", "workflow", "编排", "状态管理"], weight: 0.9 },
  { key: "multi_agent", terms: ["multi-agent", "multi agent", "多智能体"], weight: 0.8 },
  { key: "fastapi", terms: ["fastapi"], weight: 0.7 },
  { key: "llm", terms: ["llm", "大语言模型", "大模型"], weight: 0.8 },
  { key: "prompt", terms: ["prompt", "提示词"], weight: 0.5 },
  { key: "deployment", terms: ["部署", "docker", "kubernetes", "k8s"], weight: 0.8 },
  { key: "evaluation", terms: ["评测", "评估", "evaluation"], weight: 0.6 },
  { key: "java", terms: ["java"], weight: 1 },
  { key: "cpp", terms: ["c++"], weight: 1 },
  { key: "golang", terms: ["golang", "go语言"], weight: 1 }
]);
const EDUCATION_LEVELS = Object.freeze({
  "学历不限": 0,
  "大专": 1,
  "本科": 2,
  "硕士": 3,
  "博士": 4
});
const JUNIOR_ROLE_MARKERS = Object.freeze([
  "实习",
  "校招",
  "应届",
  "在校",
  "2027届",
  "2027 届"
]);
const SENIOR_ROLE_MARKERS = Object.freeze([
  "高级",
  "资深",
  "专家",
  "架构师",
  "负责人",
  "leader",
  "tech lead"
]);

const TARGET_TERMS = Object.freeze([
  "AI Agent",
  "Agent开发",
  "智能体开发",
  "AI应用开发",
  "大模型应用开发",
  "LangGraph",
  "RAG工程师"
]);

function countTerm(text, term) {
  let count = 0;
  let index = 0;
  while ((index = text.indexOf(term, index)) !== -1) {
    count += 1;
    index += term.length;
  }
  return count;
}

function skillLevelsFromText(rawText) {
  const text = String(rawText || "").toLowerCase();
  return Object.freeze(
    Object.fromEntries(
      MATCH_SKILL_GROUPS.map(({ key, terms }) => {
        const mentions = terms.reduce((sum, term) => sum + countTerm(text, term), 0);
        return [key, mentions >= 3 ? 3 : mentions > 0 ? 2 : 0];
      })
    )
  );
}

function educationFromText(text) {
  return ["博士", "硕士", "本科", "大专"].find((level) => text.includes(level)) || "学历不限";
}

function experienceYearsFromText(text) {
  const matches = [...text.matchAll(/(\d+(?:\.\d+)?)\s*年(?:工作|开发|实习)经验/gi)];
  return matches.length ? Math.max(...matches.map((match) => Number(match[1]))) : 0;
}

function clean(value) {
  return String(value || "").replace(/\s+/g, " ").trim();
}

function includesAny(text, terms) {
  const haystack = clean(text).toLowerCase();
  return (terms || []).some((term) => haystack.includes(clean(term).toLowerCase()));
}

function experienceRequirement(job) {
  const structured = clean(job.experience);
  if (structured) {
    return structured;
  }
  if (includesAny(job.title, JUNIOR_ROLE_MARKERS)) {
    return "经验不限";
  }
  const match = clean(job.jd).match(
    /经验不限|在校\/?应届|应届生|1年以内|一年以内|1-3年|1至3年|1—3年|3-5年|3至5年|3—5年|3年以上|5-10年|5至10年|5—10年|5年以上|10年以上/
  );
  return match ? match[0] : "";
}

function experienceMatchPoints(job, profile) {
  const requirement = experienceRequirement(job).toLowerCase();
  const years = Number(profile.professionalExperienceYears) || 0;
  if (/经验不限|在校\/?应届|应届生/.test(requirement)) {
    return 2;
  }
  if (/1年以内|一年以内/.test(requirement)) {
    return years >= 1 ? 2 : 1.7;
  }
  if (/1-3年|1至3年|1—3年/.test(requirement)) {
    return years >= 1 ? 1.8 : 1.1;
  }
  if (/3-5年|3至5年|3—5年|3年以上/.test(requirement)) {
    return years >= 3 ? 1.7 : 0.4;
  }
  if (/5-10年|5至10年|5—10年|5年以上|10年以上/.test(requirement)) {
    return years >= 5 ? 1.5 : 0;
  }
  return 1;
}

function educationRequirement(job) {
  const structured = clean(job.education);
  const structuredLevel = ["学历不限", "大专", "本科", "硕士", "博士"].find((level) =>
    structured.includes(level)
  );
  if (structuredLevel) {
    return structuredLevel;
  }
  const requirement = clean(job.jd);
  return ["学历不限", "大专", "本科", "硕士", "博士"].find((level) =>
    requirement.includes(level)
  ) || "学历不限";
}

function educationMatchPoints(job, profile) {
  const required = EDUCATION_LEVELS[educationRequirement(job)] || 0;
  const candidate = EDUCATION_LEVELS[clean(profile.educationLevel)] || 0;
  if (candidate >= required) {
    return 1;
  }
  return required - candidate === 1 ? 0.3 : 0;
}

export function scoreJobMatch(rawJob, rawProfile) {
  const profile = rawProfile && typeof rawProfile === "object" ? rawProfile : null;
  if (!profile || !profile.skillLevels) {
    return "";
  }

  const job = rawJob;
  const title = clean(job.title).toLowerCase();
  const fullText = clean(`${job.title} ${job.jd}`).toLowerCase();
  const targetTerms = Array.isArray(profile.targetTerms) ? profile.targetTerms : [];
  const titleMatchesTarget = includesAny(title, targetTerms);
  const textMatchesTarget = titleMatchesTarget || includesAny(fullText, targetTerms);
  let score = titleMatchesTarget ? 2 : textMatchesTarget ? 1 : 0;

  const requiredSkills = MATCH_SKILL_GROUPS.filter((group) =>
    includesAny(fullText, group.terms)
  );
  if (requiredSkills.length) {
    const totalWeight = requiredSkills.reduce((sum, group) => sum + group.weight, 0);
    const matchedWeight = requiredSkills.reduce((sum, group) => {
      const level = Math.max(0, Math.min(3, Number(profile.skillLevels[group.key]) || 0));
      return sum + group.weight * (level / 3);
    }, 0);
    score += 4 * (matchedWeight / totalWeight);
  }

  score += experienceMatchPoints(job, profile);
  score += educationMatchPoints(job, profile);

  const juniorRole = includesAny(fullText, JUNIOR_ROLE_MARKERS);
  const seniorRole = includesAny(title, SENIOR_ROLE_MARKERS);
  score += juniorRole ? 1 : seniorRole ? 0 : 0.5;

  const experienceText = experienceRequirement(job).toLowerCase();
  let cap = 10;
  if (/5-10年|5至10年|5—10年|5年以上|10年以上/.test(experienceText)) {
    cap = Math.min(cap, 4);
  } else if (/3-5年|3至5年|3—5年|3年以上/.test(experienceText)) {
    cap = Math.min(cap, 6);
  }
  const requiredEducation = educationRequirement(job);
  const candidateEducation = EDUCATION_LEVELS[clean(profile.educationLevel)] || 0;
  if (requiredEducation === "博士" && candidateEducation < EDUCATION_LEVELS["博士"]) {
    cap = Math.min(cap, 3);
  } else if (
    requiredEducation === "硕士" &&
    candidateEducation < EDUCATION_LEVELS["硕士"]
  ) {
    cap = Math.min(cap, 5);
  }
  if (seniorRole) {
    cap = Math.min(cap, 5);
  }
  return Math.max(1, Math.min(cap, Math.round(score)));
}


export function profileFromText(rawText) {
  const text = clean(rawText);
  if (!text) throw new Error('请导入 PDF 或粘贴简历正文');
  return {
    targetTerms: TARGET_TERMS,
    educationLevel: educationFromText(text),
    professionalExperienceYears: experienceYearsFromText(text),
    skillLevels: skillLevelsFromText(text)
  };
}

export function extractKeywords(job) {
  const text = [job.title, job.jd].join(' ');
  return TECHNICAL_KEYWORDS.filter(([, pattern]) => pattern.test(text))
    .map(([label]) => label).join('、');
}
