import AsyncStorage from "@react-native-async-storage/async-storage";

export type Assessments = "cas" | "symptom";

export interface Answers {
    component: string;
    question: string;
    answer: string;
    points?: number;
}

export interface Result {
    type: Assessments;
    score?: number;
    answers: Answers[];
    date: string;
}

export interface Results {
    cas: Result[];
    symptom: Result[];
}



const STORAGE_KEY = "assessment_results";

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null;
}

function isAnswer(value: unknown): value is Answers {
    return (
        isRecord(value) &&
        typeof value.component === "string" &&
        typeof value.question === "string" &&
        typeof value.answer === "string" &&
        (value.points === undefined ||
            (typeof value.points === "number" && Number.isFinite(value.points)))
    );
}

function isResult(value: unknown, type: Assessments): value is Result {
    return (
        isRecord(value) &&
        value.type === type &&
        typeof value.date === "string" &&
        !Number.isNaN(Date.parse(value.date)) &&
        Array.isArray(value.answers) &&
        value.answers.every(isAnswer) &&
        (value.score === undefined ||
            (typeof value.score === "number" && Number.isFinite(value.score)))
    );
}

function isResults(value: unknown): value is Results {
    return (
        isRecord(value) &&
        Array.isArray(value.cas) &&
        value.cas.every((result) => isResult(result, "cas")) &&
        Array.isArray(value.symptom) &&
        value.symptom.every((result) => isResult(result, "symptom"))
    );
}

async function getAll(): Promise<Results> {
    const saved = await AsyncStorage.getItem(STORAGE_KEY);
    if (saved === null) return { cas: [], symptom: [] };

    let parsed: unknown;
    try {
        parsed = JSON.parse(saved);
    } catch {
        throw new Error("Saved assessment results could not be read.");
    }

    if (!isResults(parsed)) {
        throw new Error("Saved assessment results have an invalid format.");
    }

    return parsed;
}

async function save(result: Result): Promise<void> {
    if (!isResult(result, result.type)) {
        throw new Error("Assessment result is invalid.");
    }

    const current = await getAll();
    const updated: Results =
        result.type === "cas"
            ? { ...current, cas: [...current.cas, result] }
            : { ...current, symptom: [...current.symptom, result] };

    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
}

async function clearAll(): Promise<void> {
    await AsyncStorage.removeItem(STORAGE_KEY);
}

export const ResultStorage = { getAll, save, clearAll };