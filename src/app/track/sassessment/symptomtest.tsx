import AssessmentFlow from "@/features/track/AssessmentFlow";

const questions = [

  {
    component: "Dry Eyes Severity",
    question: "If your eyes have been feeling dry, gritty, or burning, would you describe it as:",
    options: ["Mild", "Moderate", "Severe", "N/A"],
  },
  {
    component: "Dry Eyes Stability",
    question: "If your eyes have been feeling dry, gritty, or burning, over the last three months, would you describe this as:",
    options: ["Stable", "Worsening", "Improving", "N/A"],
  },
  {
    component: "Tearing Severity",
    question: "If your eyes have been watering up more than usual, with occasional dripping, would you describe it as:",
    options: ["Mild", "Moderate", "Severe", "N/A"],
  },
  {
    component: "Tearing Stability",
    question: "If your eyes have been watering up more than usual, over the last three months, would you describe this as:",
    options: ["Stable", "Worsening", "Improving", "N/A"],
  },
  {
    component: "Diplopia Severity",
    question: "If you have been experiencing double vision, would you describe it as:",
    options: ["Mild", "Moderate", "Severe", "N/A"],
  },
  {
    component: "Diplopia Stability",
    question: "If your eyes have been experiencing double vision, over the last three months, would you describe this as:",
    options: ["Stable", "Worsening", "Improving", "N/A"],
  },
  {
    component: "Eyelid Retraction Severity",
    question: "If your upper eyelid is sitting lower or higher than usual, causing your eyes to appear wider, would you describe it as:",
    options: ["Mild", "Moderate", "Severe", "N/A"],
  },
  {
    component: "Eyelid Retraction Stability",
    question: "If your upper eyelid is sitting lower or higher than usual, causing your eyes to appear wider, over the last three months, would you describe this as:",
    options: ["Stable", "Worsening", "Improving", "N/A"],
  },
  {
    component: "Photophobia Severity",
    question: "If you are experiencing sensitivity to light causing discomfort or difficulty keeping eyes open, would you describe it as:",
    options: ["Mild", "Moderate", "Severe", "N/A"],
  },
  {
    component: "Photophobia Stability",
    question: "If you are experiencing sensitivity to light causing discomfort or difficulty keeping eyes open, over the last three months, would you describe this as:",
    options: ["Stable", "Worsening", "Improving", "N/A"],
  },
  {
    component: "Color Sensitivity Severity",
    question: "If you are experiencing color sensitivity, would you describe it as:",
    options: ["Mild", "Moderate", "Severe", "N/A"],
  },
  {
    component: "Color Sensitivity Stability",
    question: "If you are experiencing color sensitivity, over the last three months, would you describe this as:",
    options: ["Stable", "Worsening", "Improving", "N/A"],
  },

];

export default function QuizScreen() { return <AssessmentFlow type="symptom" questions={questions} />; }
