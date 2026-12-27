// One entry per startup. slot = IST time from which the job may run; quota = new items a day;
// keep = most items live at once (oldest leave first); ai = needs Aether tokens.
const doc = (o) => ({ kind: "doc", ai: true, quota: 2, keep: 200, ...o });

export const jobs = {
  "grant-firn": {
    kind: "grants", slot: "00:30", quota: 30, keep: 500, name: "Grant Firn", site: "https://grant-firn.vercel.app", image: "/static/workspace/og.png", accent: "#1f6f50",
    title: "Open US federal grants for nonprofits", intro: "Live opportunities open to 501(c)(3) nonprofits, from Grants.gov. Closed grants are removed every day.",
  },
  framescout: {
    kind: "movies", slot: "01:00", quota: 1, keep: 150, name: "FrameScout", site: "https://framescout-olive.vercel.app", image: "/static/og.png", accent: "#b3472f",
    title: "New and upcoming films", intro: "First releases from the last four months and the next two, from Wikidata. Older titles drop off by themselves.",
  },
  kisansetu: {
    kind: "schemes", ai: true, slot: "02:00", quota: 4, keep: 50, name: "UNNATI", site: "https://kisansetu-wine-seven.vercel.app", image: "/opengraph-image.png", accent: "#3f7d20",
    title: "Farmer schemes in plain words", intro: "Short summaries of government farm schemes, each linked to its source. Rules change, so confirm on the official site before you apply.",
    schemes: [
      ["Pradhan Mantri Kisan Samman Nidhi", "https://pmkisan.gov.in"], ["Pradhan Mantri Fasal Bima Yojana", "https://pmfby.gov.in"],
      ["Soil Health Card Scheme", "https://soilhealth.dac.gov.in"], ["National Agriculture Market", "https://enam.gov.in"],
      ["Pradhan Mantri Krishi Sinchai Yojana"], ["Kisan Credit Card"], ["Rashtriya Krishi Vikas Yojana"], ["Atal Bhujal Yojana"],
      ["Rythu Bandhu scheme"], ["Minimum support price (India)"],
    ],
  },
  cramwise: {
    kind: "questions", ai: true, slot: "03:00", quota: 12, keep: 1200, name: "Cramwise", site: "https://cramwise.vercel.app", image: "/opengraph-image", accent: "#5b4bd6",
    title: "Practice questions with solutions", intro: "Original JEE and NEET level numericals. Every answer is recalculated by code and solved a second time before it is published.",
    chapters: ["Physics: Laws of motion", "Physics: Work, energy and power", "Physics: Current electricity", "Physics: Kinematics", "Physics: Gravitation", "Physics: Ray optics",
      "Physics: Thermodynamics", "Physics: Simple harmonic motion", "Chemistry: Mole concept", "Chemistry: Chemical kinetics", "Chemistry: Electrochemistry", "Chemistry: Solutions",
      "Chemistry: Thermochemistry", "Maths: Quadratic equations", "Maths: Sequences and series", "Maths: Probability", "Maths: Permutations and combinations", "Maths: Definite integrals"],
  },
  // Built from Cramwise's checked questions, so it costs no tokens.
  campusflow: {
    kind: "papers", slot: "05:00", quota: 1, keep: 120, name: "CampusFlow", site: "https://getcampusflow.vercel.app", image: "/opengraph-image", accent: "#0f6c8c",
    title: "Free printable class tests", intro: "Ten-question chapter tests with an answer key, for coaching centres. Print one, then paste the marks into CampusFlow.",
  },
  "people-trestle": doc({
    slot: "06:00", name: "People Trestle", site: "https://people-trestle.vercel.app", image: "/opengraph-image", accent: "#8a4b9c",
    title: "Onboarding checklists by role", intro: "Ready checklists for a new joiner's first day, week and month.",
    brief: "an onboarding checklist for ONE specific job role in a small Indian company. Sections: Before day one, Day one, First week, First month, Access and tools",
  }),
  waymark: doc({
    slot: "07:30", name: "Waymark", site: "https://waymark-black-kappa.vercel.app", image: "/opengraph-image.png", accent: "#c2570c",
    title: "Goal roadmaps", intro: "Phase-by-phase plans for career, study, fitness and side projects.",
    brief: "a phased roadmap for ONE specific personal goal (career, study, fitness, creative or side project). Sections are 4 to 6 time phases, each with concrete weekly actions and a checkpoint",
  }),
  gatherly: doc({
    slot: "09:00", name: "Gatherly", site: "https://gatherly-olive.vercel.app", image: "/opengraph-image.png", accent: "#d0364f",
    title: "Event plans", intro: "Copy-ready plans and run sheets for common events.",
    brief: "a planning template for ONE specific kind of small event in India. Sections: Before the event, Run sheet, People and roles, Supplies, After the event",
  }),
  workundo: doc({
    slot: "10:30", name: "Workundo", site: "https://workundo-mauve.vercel.app", image: "/og.png", accent: "#1d5fd1",
    title: "Hiring checklists for home and local services", intro: "What to ask, check and agree before you hire.",
    brief: "a hiring checklist for ONE specific local service (such as plumbing, tutoring or house painting). Sections: Before you call, Questions to ask, What to agree in writing, While the work is on, Before you pay",
  }),
  govindwear: doc({
    slot: "12:00", name: "Govind Attire", site: "https://govind-attire-eight.vercel.app", image: "/opengraph-image.png", accent: "#a8741a",
    title: "Shringar and care guides", intro: "Practical dressing, storage and care guides for Laddu Gopal and Krishna ji.",
    brief: "a practical guide on ONE specific topic about dressing, sizing, storing, cleaning or decorating for Laddu Gopal or Krishna idols. Be respectful; never state festival dates, scripture quotes or product claims",
  }),
};
