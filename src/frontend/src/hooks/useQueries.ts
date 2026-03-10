import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ActivityEvent, SpeechSession } from "../backend.d";
import { useActor } from "./useActor";

export function useActivityEvents() {
  const { actor, isFetching } = useActor();
  return useQuery<ActivityEvent[]>({
    queryKey: ["activityEvents"],
    queryFn: async () => {
      if (!actor) return [];
      return actor.getActivityEvents();
    },
    enabled: !!actor && !isFetching,
    refetchInterval: 3000,
  });
}

export function useSpeechSessions() {
  const { actor, isFetching } = useActor();
  return useQuery<SpeechSession[]>({
    queryKey: ["speechSessions"],
    queryFn: async () => {
      if (!actor) return [];
      return actor.getSpeechSessions();
    },
    enabled: !!actor && !isFetching,
    refetchInterval: 3000,
  });
}

export function useTranslationPhrases() {
  const { actor, isFetching } = useActor();
  return useQuery<Array<[string, string, string, string]>>({
    queryKey: ["translationPhrases"],
    queryFn: async () => {
      if (!actor) return [];
      return actor.getTranslationPhrases();
    },
    enabled: !!actor && !isFetching,
    staleTime: 60000,
  });
}

export function useSaveActivityEvent() {
  const { actor } = useActor();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      activity,
      confidence,
    }: { activity: string; confidence: bigint }) => {
      if (!actor) throw new Error("No actor");
      return actor.saveActivityEvent(activity, confidence);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["activityEvents"] });
    },
  });
}

export function useSaveSpeechResult() {
  const { actor } = useActor();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      rawText,
      englishText,
      teluguText,
      hindiText,
    }: {
      rawText: string;
      englishText: string;
      teluguText: string;
      hindiText: string;
    }) => {
      if (!actor) throw new Error("No actor");
      return actor.saveSpeechResult(
        rawText,
        englishText,
        teluguText,
        hindiText,
      );
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["speechSessions"] });
    },
  });
}

export function useClearHistory() {
  const { actor } = useActor();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      if (!actor) throw new Error("No actor");
      return actor.clearHistory();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["activityEvents"] });
      queryClient.invalidateQueries({ queryKey: ["speechSessions"] });
    },
  });
}
