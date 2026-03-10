import type { Principal } from "@icp-sdk/core/principal";
export interface Some<T> {
    __kind__: "Some";
    value: T;
}
export interface None {
    __kind__: "None";
}
export type Option<T> = Some<T> | None;
export interface ActivityEvent {
    id: bigint;
    timestamp: bigint;
    confidence: bigint;
    activity: string;
}
export interface SpeechSession {
    id: bigint;
    rawText: string;
    teluguText: string;
    englishText: string;
    timestamp: bigint;
    hindiText: string;
}
export interface backendInterface {
    clearHistory(): Promise<void>;
    getActivityEvents(): Promise<Array<ActivityEvent>>;
    getSpeechSessions(): Promise<Array<SpeechSession>>;
    getTranslationPhrases(): Promise<Array<[string, string, string, string]>>;
    saveActivityEvent(activity: string, confidence: bigint): Promise<bigint>;
    saveSpeechResult(rawText: string, englishText: string, teluguText: string, hindiText: string): Promise<bigint>;
}
