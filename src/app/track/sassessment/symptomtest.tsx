import { useState } from "react";
import { Alert, StyleSheet, Text, Pressable } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter, Stack } from "expo-router";
import { ResultStorage } from "@/features/track/resultstorage";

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

export default function QuizScreen() {
  const router = useRouter();
  const [currentQuestion, setCurrentQuestion] = useState(0);
  const [selectedAnswer, setSelectedAnswer] = useState<string | null>(null);
  const [userAnswers, setUserAnswers] = useState<{ component: string, question: string, answer: string }[]>([]);
  const [isSaving, setIsSaving] = useState(false);

  const handleSelect = (answer: string) => {
    setSelectedAnswer(answer);
  };

  const handleSubmit = async (selectedValue: string) => {
    const answer = {
      component: questions[currentQuestion].component,
      question: questions[currentQuestion].question,
      answer: selectedValue,
    };
    const nextAnswers = [...userAnswers, answer];

    if (currentQuestion < questions.length - 1) {
      setUserAnswers(nextAnswers);
      setSelectedAnswer(null);
      setCurrentQuestion(currentQuestion + 1);
    } else {
      setIsSaving(true);
      try {
        await ResultStorage.save({
          type: "symptom",
          answers: nextAnswers,
          date: new Date().toISOString(),
        });
        router.replace({
          pathname: "/track/sassessment/symptomresult",
          params: {
            answers: JSON.stringify(nextAnswers),
          },
        });
      } catch (error) {
        Alert.alert(
          "Unable to save assessment",
          error instanceof Error ? error.message : "Please try again.",
        );
      } finally {
        setIsSaving(false);
      }
    }
  };

  const submit =
    selectedAnswer === null || isSaving
      ? undefined
      : () => handleSubmit(selectedAnswer);
  const submitDisabled = submit === undefined;

  return (
    <>
      <Stack.Screen options={{ gestureEnabled: false }} />
      <SafeAreaView edges={["top", "bottom"]} style={styles.container}>
        <Text style={styles.questionCount}>
          Question {currentQuestion + 1}/{questions.length}
        </Text>
        <Text style={styles.question}>
          {questions[currentQuestion].question}
        </Text>
        {questions[currentQuestion].options.map((option, index) => (
          <Pressable
            key={index}
            style={[
              styles.option,
              selectedAnswer === option && styles.selectedOption
            ]}
            onPress={() => handleSelect(option)}
          >
            <Text style={styles.optionText}>{option}</Text>
          </Pressable>
        ))}

        <Pressable
          style={[
            styles.submitButton,
            submitDisabled && styles.disabledButton
          ]}
          onPress={submit}
          disabled={submitDisabled}
        >
          <Text style={styles.submitButtonText}>
            {isSaving
              ? "Saving..."
              : currentQuestion < questions.length - 1
                ? "Next"
                : "Submit"}
          </Text>
        </Pressable>
      </SafeAreaView>
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: 20,
    paddingTop: 24,
    paddingBottom: 20,
    backgroundColor: "#fff",
  },
  questionCount: {
    fontFamily: "Georgia",
    fontSize: 18,
    color: "#666",
    marginBottom: 20,
  },
  question: {
    fontFamily: "Georgia",
    fontSize: 24,
    fontWeight: "bold",
    marginBottom: 30,
  },
  option: {
    backgroundColor: "#f0f0f0",
    padding: 15,
    borderRadius: 10,
    marginBottom: 15,
  },
  selectedOption: {
    backgroundColor: "#d4e6ff",
    borderWidth: 1,
    borderColor: "#3498db",
  },
  optionText: {
    fontFamily: "Georgia",
    fontSize: 18,
  },
  submitButton: {
    backgroundColor: "#3498db",
    padding: 15,
    borderRadius: 10,
    marginTop: 20,
    alignItems: "center",
  },
  disabledButton: {
    backgroundColor: "#cccccc",
  },
  submitButtonText: {
    fontFamily: "Georgia",
    color: "white",
    fontSize: 18,
    fontWeight: "600",
  },
});