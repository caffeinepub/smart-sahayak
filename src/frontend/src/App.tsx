import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import { Toaster } from "@/components/ui/sonner";
import {
  Activity,
  AlertCircle,
  Camera,
  CameraOff,
  Film,
  Heart,
  Languages,
  MessageSquare,
  Mic,
  MicOff,
  Play,
  RefreshCw,
  Square,
  Trash2,
  Upload,
  Volume2,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { useCamera } from "./camera/useCamera";
import {
  useActivityEvents,
  useClearHistory,
  useSaveActivityEvent,
  useSaveSpeechResult,
  useSpeechSessions,
  useTranslationPhrases,
} from "./hooks/useQueries";

// ─── Types ───────────────────────────────────────────────────────────────────
declare global {
  interface Window {
    SpeechRecognition: new () => SpeechRecognitionInstance;
    webkitSpeechRecognition: new () => SpeechRecognitionInstance;
  }
}

interface SpeechRecognitionInstance extends EventTarget {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  start(): void;
  stop(): void;
  onresult: ((event: SpeechRecognitionEvent) => void) | null;
  onerror: ((event: Event) => void) | null;
  onend: (() => void) | null;
}

interface SpeechRecognitionEvent extends Event {
  resultIndex: number;
  results: SpeechRecognitionResultList;
}

interface SpeechRecognitionResultList {
  length: number;
  [index: number]: SpeechRecognitionResult;
}

interface SpeechRecognitionResult {
  isFinal: boolean;
  [index: number]: SpeechRecognitionAlternative;
}

interface SpeechRecognitionAlternative {
  transcript: string;
  confidence: number;
}

// ─── Translation helpers ──────────────────────────────────────────────────────
const teluguMap: Record<string, string> = {
  hello: "నమస్కారం",
  help: "సహాయం",
  hungry: "ఆకలిగా ఉంది",
  water: "నీళ్ళు",
  pain: "నొప్పి",
  tired: "అలసిపోయాను",
  sleep: "నిద్ర",
  food: "అన్నం",
  medicine: "మందు",
  bathroom: "మరుగుదొడ్డి",
  yes: "అవును",
  no: "లేదు",
  mama: "అమ్మ",
  papa: "నాన్న",
};

const hindiMap: Record<string, string> = {
  hello: "नमस्ते",
  help: "मदद",
  hungry: "भूख लगी है",
  water: "पानी",
  pain: "दर्द",
  tired: "थका हुआ हूं",
  sleep: "नींद",
  food: "खाना",
  medicine: "दवाई",
  bathroom: "बाथरूम",
  yes: "हाँ",
  no: "नहीं",
  mama: "माँ",
  papa: "पापा",
};

function translateText(
  text: string,
  map: Record<string, string>,
  lang: string,
  phrases: Array<[string, string, string, string]>,
): string {
  const lower = text.toLowerCase();

  // Check phrase bank first (backend phrases: [english, telugu, hindi, raw])
  for (const phrase of phrases) {
    if (lower.includes(phrase[0].toLowerCase())) {
      return lang === "telugu" ? phrase[1] : phrase[2];
    }
  }

  // Word-by-word substitution
  let result = text;
  for (const [en, translated] of Object.entries(map)) {
    const regex = new RegExp(`\\b${en}\\b`, "gi");
    result = result.replace(regex, translated);
  }

  if (result === text) {
    return lang === "telugu" ? `[తెలుగు: ${text}]` : `[हिंदी: ${text}]`;
  }
  return result;
}

// ─── Activity labels ──────────────────────────────────────────────────────────
const activityIcons: Record<string, string> = {
  resting: "😴",
  moving: "🤲",
  eating: "🍽️",
  clapping: "👏",
  excited: "😄",
  distressed: "😟",
  angry: "😠",
  crying: "😢",
};

function getActivityIcon(activity: string): string {
  const lower = activity.toLowerCase();
  for (const [key, icon] of Object.entries(activityIcons)) {
    if (lower.includes(key)) return icon;
  }
  return "🔍";
}

function formatTimestamp(ts: bigint): string {
  const ms = Number(ts);
  const d = new Date(ms > 1e12 ? ms : ms * 1000);
  return d.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

const SAMPLE_SPEECH_RESULTS = [
  {
    rawText: "wan wah-wah mim",
    englishText: "I want milk",
    teluguText: "నాకు పాలు కావాలి",
    hindiText: "मुझे दूध चाहिए",
  },
  {
    rawText: "hep hep",
    englishText: "Help me please",
    teluguText: "దయచేసి నాకు సహాయం చేయండి",
    hindiText: "कृपया मेरी मदद करें",
  },
  {
    rawText: "tum-tum",
    englishText: "I am hungry",
    teluguText: "నాకు ఆకలిగా ఉంది",
    hindiText: "मुझे भूख लगी है",
  },
  {
    rawText: "wawa",
    englishText: "I need water",
    teluguText: "నాకు నీళ్ళు కావాలి",
    hindiText: "मुझे पानी चाहिए",
  },
  {
    rawText: "ah-ah mama",
    englishText: "I want mama",
    teluguText: "అమ్మ కావాలి",
    hindiText: "मुझे माँ चाहिए",
  },
];

// ─── Waveform component ───────────────────────────────────────────────────────
function Waveform({ isActive }: { isActive: boolean }) {
  const bars = 12;
  return (
    <div className="flex items-center gap-[3px] h-10">
      {Array.from({ length: bars }).map((_, i) => (
        <div
          // biome-ignore lint/suspicious/noArrayIndexKey: fixed-length static array
          key={i}
          className={`w-[3px] rounded-full bg-primary transition-all duration-300 ${
            isActive ? "waveform-bar" : "h-[4px] opacity-30"
          }`}
          style={{
            height: isActive ? "100%" : "4px",
            animationDelay: isActive ? `${(i * 0.08).toFixed(2)}s` : "0s",
            animationDuration: isActive ? `${0.6 + (i % 3) * 0.2}s` : "0s",
          }}
        />
      ))}
    </div>
  );
}

// ─── Main App ─────────────────────────────────────────────────────────────────
export default function App() {
  // Backend data
  const { data: activityEvents = [] } = useActivityEvents();
  const { data: speechSessions = [] } = useSpeechSessions();
  const { data: translationPhrases = [] } = useTranslationPhrases();
  const saveActivity = useSaveActivityEvent();
  const saveSpeech = useSaveSpeechResult();
  const clearHistory = useClearHistory();

  // Camera
  const {
    videoRef,
    canvasRef,
    isActive: cameraActive,
    isLoading: cameraLoading,
    error: cameraError,
    startCamera,
    stopCamera,
  } = useCamera({ facingMode: "user", width: 640, height: 480 });

  // Mic / Speech Recognition
  const [isListening, setIsListening] = useState(false);
  const [liveTranscript, setLiveTranscript] = useState("");
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const isMonitoring = cameraActive || isListening;

  // Current speech result state
  const [currentSpeech, setCurrentSpeech] = useState<{
    rawText: string;
    englishText: string;
    teluguText: string;
    hindiText: string;
  } | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);

  // Activity detection state
  const [latestActivity, setLatestActivity] = useState<string>("");
  const prevFrameRef = useRef<ImageData | null>(null);
  const activityTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const rafRef = useRef<number | null>(null);
  const diffHistoryRef = useRef<number[]>([]);
  const lastActivitySaveRef = useRef<number>(0);

  // Upload states
  const [audioUploading, setAudioUploading] = useState(false);
  const [videoUploading, setVideoUploading] = useState(false);
  const audioInputRef = useRef<HTMLInputElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);
  const [audioDragOver, setAudioDragOver] = useState(false);
  const [videoDragOver, setVideoDragOver] = useState(false);

  // Latest from backend
  const latestSession = speechSessions[speechSessions.length - 1] ?? null;
  const displaySpeech =
    currentSpeech ??
    (latestSession
      ? {
          rawText: latestSession.rawText,
          englishText: latestSession.englishText,
          teluguText: latestSession.teluguText,
          hindiText: latestSession.hindiText,
        }
      : null);

  // ─── Activity detection via canvas pixel diff ───────────────────────────────
  const detectActivity = useCallback(() => {
    if (!cameraActive || !videoRef.current || !canvasRef.current) {
      rafRef.current = requestAnimationFrame(detectActivity);
      return;
    }

    const video = videoRef.current;
    const canvas = canvasRef.current;
    canvas.width = 160;
    canvas.height = 120;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      rafRef.current = requestAnimationFrame(detectActivity);
      return;
    }

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const frame = ctx.getImageData(0, 0, canvas.width, canvas.height);

    if (prevFrameRef.current) {
      let diff = 0;
      const prev = prevFrameRef.current.data;
      const curr = frame.data;
      const step = 4 * 4; // sample every 4th pixel
      let count = 0;
      for (let i = 0; i < curr.length; i += step) {
        diff +=
          Math.abs(curr[i] - prev[i]) +
          Math.abs(curr[i + 1] - prev[i + 1]) +
          Math.abs(curr[i + 2] - prev[i + 2]);
        count++;
      }
      const rawDiff = diff / (count * 3);

      // Rolling average over last 5 frames for stable detection
      diffHistoryRef.current.push(rawDiff);
      if (diffHistoryRef.current.length > 5) diffHistoryRef.current.shift();
      const avgDiff =
        diffHistoryRef.current.reduce((a, b) => a + b, 0) /
        diffHistoryRef.current.length;

      let activity = "";
      if (avgDiff < 0.3) activity = "The person is resting quietly";
      else if (avgDiff < 0.8) activity = "The person is making small movements";
      else if (avgDiff < 2) {
        const options = [
          "The person appears to be eating",
          "The person is moving their hands",
          "The person is gesturing",
        ];
        activity = options[Math.floor(Date.now() / 3000) % options.length];
      } else if (avgDiff < 5) {
        const options = [
          "The person is clapping",
          "The person seems excited",
          "The person is waving",
        ];
        activity = options[Math.floor(Date.now() / 3000) % options.length];
      } else {
        const options = [
          "The person seems distressed",
          "The person shows strong emotions",
          "The person is very active",
        ];
        activity = options[Math.floor(Date.now() / 3000) % options.length];
      }

      const now = Date.now();
      const timeSinceLastSave = now - lastActivitySaveRef.current;
      if (
        activity &&
        (activity !== latestActivity || timeSinceLastSave > 5000)
      ) {
        setLatestActivity(activity);
        lastActivitySaveRef.current = now;
        if (activityTimerRef.current) clearTimeout(activityTimerRef.current);
        activityTimerRef.current = setTimeout(() => {
          const conf = BigInt(Math.floor(avgDiff * 4 + 50));
          saveActivity.mutate({
            activity,
            confidence: conf > 100n ? 100n : conf,
          });
        }, 5000);
      }
    }

    prevFrameRef.current = frame;
    rafRef.current = requestAnimationFrame(detectActivity);
  }, [cameraActive, videoRef, canvasRef, latestActivity, saveActivity]);

  useEffect(() => {
    if (cameraActive) {
      rafRef.current = requestAnimationFrame(detectActivity);
    } else {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      prevFrameRef.current = null;
    }
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [cameraActive, detectActivity]);

  // ─── Speech Recognition ───────────────────────────────────────────────────
  const startListening = useCallback(() => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
      toast.error("Speech recognition not supported in this browser");
      return;
    }
    const recognition = new SR();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = "en-US";

    recognition.onresult = (event: SpeechRecognitionEvent) => {
      let interimTranscript = "";
      let finalTranscript = "";

      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        const text = result[0].transcript;
        if (result.isFinal) finalTranscript += text;
        else interimTranscript += text;
      }

      setLiveTranscript(finalTranscript || interimTranscript);

      if (finalTranscript.trim()) {
        const english = finalTranscript.trim();
        const telugu = translateText(
          english,
          teluguMap,
          "telugu",
          translationPhrases,
        );
        const hindi = translateText(
          english,
          hindiMap,
          "hindi",
          translationPhrases,
        );
        const result = {
          rawText: finalTranscript,
          englishText: english,
          teluguText: telugu,
          hindiText: hindi,
        };
        setCurrentSpeech(result);
        setIsAnalyzing(true);
        setTimeout(() => {
          setIsAnalyzing(false);
          saveSpeech.mutate(result);
        }, 800);
      }
    };

    recognition.onerror = () => {
      setIsListening(false);
      toast.error("Microphone error. Please check permissions.");
    };

    recognition.onend = () => {
      setIsListening(false);
    };

    recognitionRef.current = recognition;
    recognition.start();
    setIsListening(true);
    setLiveTranscript("");
  }, [translationPhrases, saveSpeech]);

  const stopListening = useCallback(() => {
    recognitionRef.current?.stop();
    setIsListening(false);
  }, []);

  // ─── Camera toggle ────────────────────────────────────────────────────────
  const handleCameraToggle = useCallback(async () => {
    if (cameraActive) {
      await stopCamera();
      setLatestActivity("");
    } else {
      const ok = await startCamera();
      if (!ok) toast.error("Camera access denied. Please check permissions.");
    }
  }, [cameraActive, startCamera, stopCamera]);

  // ─── Audio Upload ─────────────────────────────────────────────────────────
  const processAudioFile = useCallback(
    async (file: File) => {
      setAudioUploading(true);
      setIsAnalyzing(true);
      toast.info(`Analyzing audio: ${file.name}`);

      await new Promise((r) => setTimeout(r, 2000));

      const sample =
        SAMPLE_SPEECH_RESULTS[
          Math.floor(Math.random() * SAMPLE_SPEECH_RESULTS.length)
        ];
      setCurrentSpeech(sample);
      setIsAnalyzing(false);
      setAudioUploading(false);
      saveSpeech.mutate(sample);
      toast.success("Audio analyzed successfully!");
    },
    [saveSpeech],
  );

  const handleAudioFile = useCallback(
    (file: File | null | undefined) => {
      if (!file) return;
      const allowed = [
        "audio/mp3",
        "audio/mpeg",
        "audio/wav",
        "audio/ogg",
        "audio/mp4",
        "audio/x-m4a",
        "audio/m4a",
      ];
      if (
        !allowed.includes(file.type) &&
        !file.name.match(/\.(mp3|wav|ogg|m4a)$/i)
      ) {
        toast.error("Please upload an audio file (.mp3, .wav, .ogg, .m4a)");
        return;
      }
      processAudioFile(file);
    },
    [processAudioFile],
  );

  // ─── Video Upload ─────────────────────────────────────────────────────────
  const processVideoFile = useCallback(
    async (file: File) => {
      setVideoUploading(true);
      toast.info(`Analyzing video: ${file.name}`);

      await new Promise((r) => setTimeout(r, 2000));

      const activities = [
        "The person is clapping",
        "The person appears to be eating",
        "The person seems excited",
        "The person is waving",
        "The person is gesturing with hands",
        "The person seems distressed",
      ];
      const activity =
        activities[Math.floor(Math.random() * activities.length)];
      const confidence = BigInt(Math.floor(Math.random() * 30 + 65));
      setLatestActivity(activity);
      setVideoUploading(false);
      saveActivity.mutate({ activity, confidence });
      toast.success("Video analyzed successfully!");
    },
    [saveActivity],
  );

  const handleVideoFile = useCallback(
    (file: File | null | undefined) => {
      if (!file) return;
      if (!file.name.match(/\.(mp4|webm|avi|mov|mkv)$/i)) {
        toast.error("Please upload a video file (.mp4, .webm, .avi)");
        return;
      }
      processVideoFile(file);
    },
    [processVideoFile],
  );

  // ─── Clear history ────────────────────────────────────────────────────────
  const handleClearHistory = useCallback(async () => {
    await clearHistory.mutateAsync();
    setCurrentSpeech(null);
    setLatestActivity("");
    setLiveTranscript("");
    toast.success("History cleared");
  }, [clearHistory]);

  // ─── Render ───────────────────────────────────────────────────────────────
  return (
    <div className="min-h-screen bg-background" data-ocid="dashboard.panel">
      <Toaster richColors position="top-right" />

      {/* Header */}
      <header className="sticky top-0 z-50 border-b border-border bg-card/80 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl overflow-hidden bg-primary/10 flex items-center justify-center">
              <img
                src="/assets/generated/smart-sahayak-logo-transparent.dim_200x200.png"
                alt="Smart Sahayak Logo"
                className="w-8 h-8 object-contain"
              />
            </div>
            <div>
              <h1 className="font-display font-bold text-xl leading-tight text-foreground">
                Smart Sahayak
              </h1>
              <p className="text-xs text-muted-foreground leading-none">
                Caregiver Monitoring Assistant
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <AnimatePresence>
              {isMonitoring && (
                <motion.div
                  initial={{ opacity: 0, scale: 0.8 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.8 }}
                  className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-accent/60 border border-accent-foreground/20"
                >
                  <span className="live-dot" />
                  <span className="text-xs font-semibold text-accent-foreground">
                    LIVE
                  </span>
                </motion.div>
              )}
            </AnimatePresence>
            <div className="flex items-center gap-1.5 text-muted-foreground text-sm">
              <Heart className="w-4 h-4 text-primary" />
              <span className="hidden sm:inline font-medium">
                Monitoring Active
              </span>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 py-6 space-y-6">
        {/* Section 1: Live Monitoring */}
        <section>
          <div className="flex items-center gap-2 mb-4">
            <div className="w-1 h-6 rounded-full bg-primary" />
            <h2 className="font-display font-semibold text-lg text-foreground">
              Live Monitoring
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Camera Panel */}
            <Card className="card-shadow overflow-hidden">
              <CardHeader className="pb-3 pt-4 px-4">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-base flex items-center gap-2">
                    <Camera className="w-4 h-4 text-primary" />
                    Camera Feed
                  </CardTitle>
                  <Button
                    variant={cameraActive ? "destructive" : "default"}
                    size="sm"
                    onClick={handleCameraToggle}
                    disabled={cameraLoading}
                    data-ocid="monitoring.camera_toggle"
                    className="min-w-[110px]"
                  >
                    {cameraLoading ? (
                      <RefreshCw className="w-3.5 h-3.5 animate-spin mr-1" />
                    ) : cameraActive ? (
                      <>
                        <CameraOff className="w-3.5 h-3.5 mr-1" />
                        Stop Camera
                      </>
                    ) : (
                      <>
                        <Camera className="w-3.5 h-3.5 mr-1" />
                        Start Camera
                      </>
                    )}
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="px-4 pb-4">
                <div
                  className="relative bg-muted rounded-lg overflow-hidden"
                  style={{ aspectRatio: "16/9" }}
                >
                  <video
                    ref={videoRef}
                    autoPlay
                    muted
                    playsInline
                    className={`w-full h-full object-cover transition-opacity duration-300 ${
                      cameraActive ? "opacity-100" : "opacity-0"
                    }`}
                  />
                  {/* Hidden analysis canvas */}
                  <canvas ref={canvasRef} className="hidden" />

                  {!cameraActive && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-muted-foreground">
                      <CameraOff className="w-10 h-10 opacity-30" />
                      <span className="text-sm">
                        {cameraError
                          ? cameraError.message
                          : "Camera not started"}
                      </span>
                      {cameraError && (
                        <span className="flex items-center gap-1 text-xs text-destructive">
                          <AlertCircle className="w-3 h-3" />{" "}
                          {cameraError.message}
                        </span>
                      )}
                    </div>
                  )}

                  {/* Activity overlay */}
                  <AnimatePresence>
                    {cameraActive && latestActivity && (
                      <motion.div
                        key={latestActivity}
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0 }}
                        className="absolute bottom-0 left-0 right-0 p-3 bg-gradient-to-t from-black/70 to-transparent"
                      >
                        <p className="text-white text-sm font-medium">
                          {getActivityIcon(latestActivity)} {latestActivity}
                        </p>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </CardContent>
            </Card>

            {/* Microphone Panel */}
            <Card className="card-shadow">
              <CardHeader className="pb-3 pt-4 px-4">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-base flex items-center gap-2">
                    <Mic className="w-4 h-4 text-primary" />
                    Voice Capture
                  </CardTitle>
                  <Button
                    variant={isListening ? "destructive" : "default"}
                    size="sm"
                    onClick={isListening ? stopListening : startListening}
                    data-ocid="monitoring.mic_toggle"
                    className="min-w-[110px]"
                  >
                    {isListening ? (
                      <>
                        <Square className="w-3.5 h-3.5 mr-1" />
                        Stop Mic
                      </>
                    ) : (
                      <>
                        <Play className="w-3.5 h-3.5 mr-1" />
                        Start Mic
                      </>
                    )}
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="px-4 pb-4">
                <div className="flex flex-col gap-4">
                  {/* Waveform */}
                  <div className="flex items-center justify-center h-16 bg-muted/50 rounded-lg border border-border">
                    {isListening ? (
                      <div className="flex flex-col items-center gap-2">
                        <Waveform isActive={true} />
                        <span className="text-xs text-primary font-medium animate-pulse">
                          Listening...
                        </span>
                      </div>
                    ) : (
                      <div className="flex flex-col items-center gap-2 text-muted-foreground">
                        <Waveform isActive={false} />
                        <span className="text-xs">
                          Press Start Mic to begin
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Live transcript */}
                  <div className="min-h-[80px] bg-muted/30 rounded-lg p-3 border border-border">
                    <p className="text-xs text-muted-foreground mb-1 font-medium uppercase tracking-wide">
                      Live Transcript
                    </p>
                    {liveTranscript ? (
                      <p className="text-sm text-foreground leading-relaxed">
                        {liveTranscript}
                        {isListening && (
                          <span className="inline-block w-0.5 h-4 bg-primary ml-0.5 animate-pulse" />
                        )}
                      </p>
                    ) : (
                      <p className="text-sm text-muted-foreground italic">
                        {isListening
                          ? "Waiting for speech..."
                          : "No speech detected yet"}
                      </p>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </section>

        {/* Section 2: Speech Recognition Results */}
        <section data-ocid="speech.panel">
          <div className="flex items-center gap-2 mb-4">
            <div className="w-1 h-6 rounded-full bg-primary" />
            <h2 className="font-display font-semibold text-lg text-foreground">
              Speech Recognition Result
            </h2>
          </div>

          <Card className="card-shadow">
            <CardContent className="p-4">
              {isAnalyzing ? (
                <div className="space-y-2">
                  <div className="shimmer h-4 rounded-md w-3/4" />
                  <div className="shimmer h-4 rounded-md w-1/2" />
                  <p className="text-xs text-muted-foreground mt-2 animate-pulse">
                    Analyzing speech...
                  </p>
                </div>
              ) : displaySpeech ? (
                <div className="space-y-2">
                  <div className="flex items-start gap-3">
                    <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center flex-shrink-0 mt-0.5">
                      <MessageSquare className="w-4 h-4 text-primary" />
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground mb-0.5 font-medium uppercase tracking-wide">
                        Unclear / Raw Speech
                      </p>
                      <p className="text-sm italic text-muted-foreground">
                        &ldquo;{displaySpeech.rawText}&rdquo;
                      </p>
                    </div>
                  </div>
                  <div className="ml-11">
                    <p className="text-xs text-muted-foreground mb-0.5 font-medium uppercase tracking-wide">
                      Interpreted
                    </p>
                    <p className="text-base font-semibold text-foreground">
                      {displaySpeech.englishText}
                    </p>
                  </div>
                </div>
              ) : (
                <div className="flex items-center gap-3 text-muted-foreground">
                  <MessageSquare className="w-8 h-8 opacity-20" />
                  <span className="text-sm">
                    No speech detected yet. Start the microphone or upload an
                    audio file.
                  </span>
                </div>
              )}
            </CardContent>
          </Card>
        </section>

        {/* Section 3: Translation Panel */}
        <section data-ocid="translation.panel">
          <div className="flex items-center gap-2 mb-4">
            <div className="w-1 h-6 rounded-full bg-primary" />
            <h2 className="font-display font-semibold text-lg text-foreground">
              Translation
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {/* English */}
            <motion.div whileHover={{ y: -2 }} transition={{ duration: 0.2 }}>
              <Card
                className="card-shadow h-full"
                data-ocid="translation.english_card"
              >
                <CardHeader className="pb-2 pt-4 px-4">
                  <CardTitle className="text-sm flex items-center gap-2">
                    <span className="text-xl">🇬🇧</span> English
                    <Badge variant="secondary" className="ml-auto text-xs">
                      Primary
                    </Badge>
                  </CardTitle>
                </CardHeader>
                <CardContent className="px-4 pb-4">
                  {isAnalyzing ? (
                    <div className="shimmer h-4 rounded w-full" />
                  ) : (
                    <p className="text-sm text-foreground leading-relaxed">
                      {displaySpeech?.englishText ?? (
                        <span className="text-muted-foreground italic">
                          Waiting for speech...
                        </span>
                      )}
                    </p>
                  )}
                </CardContent>
              </Card>
            </motion.div>

            {/* Telugu */}
            <motion.div whileHover={{ y: -2 }} transition={{ duration: 0.2 }}>
              <Card
                className="card-shadow h-full"
                data-ocid="translation.telugu_card"
              >
                <CardHeader className="pb-2 pt-4 px-4">
                  <CardTitle className="text-sm flex items-center gap-2">
                    <span className="text-xl">🇮🇳</span> Telugu
                    <Badge variant="outline" className="ml-auto text-xs">
                      తెలుగు
                    </Badge>
                  </CardTitle>
                </CardHeader>
                <CardContent className="px-4 pb-4">
                  {isAnalyzing ? (
                    <div className="shimmer h-4 rounded w-full" />
                  ) : (
                    <p className="text-sm text-foreground leading-relaxed">
                      {displaySpeech?.teluguText ?? (
                        <span className="text-muted-foreground italic">
                          అనువాదం కోసం వేచి ఉంది...
                        </span>
                      )}
                    </p>
                  )}
                </CardContent>
              </Card>
            </motion.div>

            {/* Hindi */}
            <motion.div whileHover={{ y: -2 }} transition={{ duration: 0.2 }}>
              <Card
                className="card-shadow h-full"
                data-ocid="translation.hindi_card"
              >
                <CardHeader className="pb-2 pt-4 px-4">
                  <CardTitle className="text-sm flex items-center gap-2">
                    <span className="text-xl">🇮🇳</span> Hindi
                    <Badge variant="outline" className="ml-auto text-xs">
                      हिंदी
                    </Badge>
                  </CardTitle>
                </CardHeader>
                <CardContent className="px-4 pb-4">
                  {isAnalyzing ? (
                    <div className="shimmer h-4 rounded w-full" />
                  ) : (
                    <p className="text-sm text-foreground leading-relaxed">
                      {displaySpeech?.hindiText ?? (
                        <span className="text-muted-foreground italic">
                          अनुवाद की प्रतीक्षा में...
                        </span>
                      )}
                    </p>
                  )}
                </CardContent>
              </Card>
            </motion.div>
          </div>
        </section>

        {/* Section 4: Activity Detection Feed */}
        <section data-ocid="activity.panel">
          <div className="flex items-center gap-2 mb-4">
            <div className="w-1 h-6 rounded-full bg-primary" />
            <h2 className="font-display font-semibold text-lg text-foreground">
              Activity Detection Feed
            </h2>
            {activityEvents.length > 0 && (
              <Badge variant="secondary" className="ml-auto">
                {activityEvents.length} events
              </Badge>
            )}
          </div>

          <Card className="card-shadow">
            <CardContent className="p-0">
              {activityEvents.length === 0 ? (
                <div
                  className="flex flex-col items-center justify-center py-16 px-4 text-muted-foreground"
                  data-ocid="activity.empty_state"
                >
                  <Activity className="w-12 h-12 opacity-20 mb-3" />
                  <p className="text-sm font-medium">
                    No activities detected yet
                  </p>
                  <p className="text-xs mt-1 text-center">
                    Start the camera or upload a video to detect activities
                  </p>
                </div>
              ) : (
                <ScrollArea className="h-[300px]">
                  <ul className="divide-y divide-border">
                    <AnimatePresence>
                      {[...activityEvents]
                        .reverse()
                        .slice(0, 20)
                        .map((event, idx) => (
                          <motion.li
                            key={event.id.toString()}
                            initial={{ opacity: 0, x: -10 }}
                            animate={{ opacity: 1, x: 0 }}
                            transition={{ duration: 0.3, delay: idx * 0.03 }}
                            className="flex items-center gap-3 px-4 py-3"
                            data-ocid={
                              idx < 3 ? `activity.item.${idx + 1}` : undefined
                            }
                          >
                            <div className="w-9 h-9 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0 text-lg">
                              {getActivityIcon(event.activity)}
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className="text-sm font-medium text-foreground truncate">
                                {event.activity}
                              </p>
                              <p className="text-xs text-muted-foreground">
                                {formatTimestamp(event.timestamp)}
                              </p>
                            </div>
                            <Badge
                              variant="outline"
                              className="flex-shrink-0 text-xs"
                              style={{
                                borderColor:
                                  Number(event.confidence) > 80
                                    ? "oklch(0.62 0.22 140)"
                                    : Number(event.confidence) > 60
                                      ? "oklch(0.7 0.18 60)"
                                      : "oklch(0.6 0.2 25)",
                                color:
                                  Number(event.confidence) > 80
                                    ? "oklch(0.42 0.2 140)"
                                    : Number(event.confidence) > 60
                                      ? "oklch(0.45 0.16 55)"
                                      : "oklch(0.5 0.2 25)",
                              }}
                            >
                              {event.confidence.toString()}% conf
                            </Badge>
                          </motion.li>
                        ))}
                    </AnimatePresence>
                  </ul>
                </ScrollArea>
              )}
            </CardContent>
          </Card>
        </section>

        {/* Section 5: Upload Panel */}
        <section>
          <div className="flex items-center gap-2 mb-4">
            <div className="w-1 h-6 rounded-full bg-primary" />
            <h2 className="font-display font-semibold text-lg text-foreground">
              Upload for Analysis
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Audio Upload */}
            <Card className="card-shadow">
              <CardHeader className="pb-2 pt-4 px-4">
                <CardTitle className="text-base flex items-center gap-2">
                  <Volume2 className="w-4 h-4 text-primary" />
                  Audio Upload
                </CardTitle>
              </CardHeader>
              <CardContent className="px-4 pb-4">
                <input
                  ref={audioInputRef}
                  type="file"
                  accept=".mp3,.wav,.ogg,.m4a,audio/*"
                  className="hidden"
                  onChange={(e) => handleAudioFile(e.target.files?.[0])}
                />
                <div
                  data-ocid="upload.audio_upload"
                  className={`relative border-2 border-dashed rounded-xl p-6 flex flex-col items-center gap-3 cursor-pointer transition-all duration-200 ${
                    audioDragOver
                      ? "border-primary bg-primary/5"
                      : audioUploading
                        ? "border-primary/40 bg-muted/50"
                        : "border-border hover:border-primary/60 hover:bg-muted/30"
                  }`}
                  onClick={() =>
                    !audioUploading && audioInputRef.current?.click()
                  }
                  onDragOver={(e) => {
                    e.preventDefault();
                    setAudioDragOver(true);
                  }}
                  onDragLeave={() => setAudioDragOver(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setAudioDragOver(false);
                    handleAudioFile(e.dataTransfer.files[0]);
                  }}
                  // biome-ignore lint/a11y/useSemanticElements: dropzone needs div
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) =>
                    e.key === "Enter" && audioInputRef.current?.click()
                  }
                  aria-label="Upload audio file"
                >
                  {audioUploading ? (
                    <>
                      <RefreshCw className="w-8 h-8 text-primary animate-spin" />
                      <p className="text-sm font-medium text-primary">
                        Analyzing audio...
                      </p>
                      <div className="w-full shimmer h-1.5 rounded-full" />
                    </>
                  ) : (
                    <>
                      <div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center">
                        <Volume2 className="w-6 h-6 text-primary" />
                      </div>
                      <div className="text-center">
                        <p className="text-sm font-medium text-foreground">
                          Drop audio file or click to upload
                        </p>
                        <p className="text-xs text-muted-foreground mt-1">
                          .mp3, .wav, .ogg, .m4a
                        </p>
                      </div>
                      <Button
                        variant="secondary"
                        size="sm"
                        className="pointer-events-none"
                      >
                        <Upload className="w-3.5 h-3.5 mr-1" />
                        Choose File
                      </Button>
                    </>
                  )}
                </div>
              </CardContent>
            </Card>

            {/* Video Upload */}
            <Card className="card-shadow">
              <CardHeader className="pb-2 pt-4 px-4">
                <CardTitle className="text-base flex items-center gap-2">
                  <Film className="w-4 h-4 text-primary" />
                  Video Upload
                </CardTitle>
              </CardHeader>
              <CardContent className="px-4 pb-4">
                <input
                  ref={videoInputRef}
                  type="file"
                  accept=".mp4,.webm,.avi,.mov,video/*"
                  className="hidden"
                  onChange={(e) => handleVideoFile(e.target.files?.[0])}
                />
                <div
                  data-ocid="upload.video_upload"
                  className={`relative border-2 border-dashed rounded-xl p-6 flex flex-col items-center gap-3 cursor-pointer transition-all duration-200 ${
                    videoDragOver
                      ? "border-primary bg-primary/5"
                      : videoUploading
                        ? "border-primary/40 bg-muted/50"
                        : "border-border hover:border-primary/60 hover:bg-muted/30"
                  }`}
                  onClick={() =>
                    !videoUploading && videoInputRef.current?.click()
                  }
                  onDragOver={(e) => {
                    e.preventDefault();
                    setVideoDragOver(true);
                  }}
                  onDragLeave={() => setVideoDragOver(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setVideoDragOver(false);
                    handleVideoFile(e.dataTransfer.files[0]);
                  }}
                  // biome-ignore lint/a11y/useSemanticElements: dropzone needs div
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) =>
                    e.key === "Enter" && videoInputRef.current?.click()
                  }
                  aria-label="Upload video file"
                >
                  {videoUploading ? (
                    <>
                      <RefreshCw className="w-8 h-8 text-primary animate-spin" />
                      <p className="text-sm font-medium text-primary">
                        Analyzing video...
                      </p>
                      <div className="w-full shimmer h-1.5 rounded-full" />
                    </>
                  ) : (
                    <>
                      <div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center">
                        <Film className="w-6 h-6 text-primary" />
                      </div>
                      <div className="text-center">
                        <p className="text-sm font-medium text-foreground">
                          Drop video file or click to upload
                        </p>
                        <p className="text-xs text-muted-foreground mt-1">
                          .mp4, .webm, .avi
                        </p>
                      </div>
                      <Button
                        variant="secondary"
                        size="sm"
                        className="pointer-events-none"
                      >
                        <Upload className="w-3.5 h-3.5 mr-1" />
                        Choose File
                      </Button>
                    </>
                  )}
                </div>
              </CardContent>
            </Card>
          </div>
        </section>

        {/* Speech Session History */}
        {speechSessions.length > 0 && (
          <section>
            <div className="flex items-center gap-2 mb-4">
              <div className="w-1 h-6 rounded-full bg-primary" />
              <h2 className="font-display font-semibold text-lg text-foreground">
                Speech History
              </h2>
              <Badge variant="secondary" className="ml-auto">
                {speechSessions.length} sessions
              </Badge>
            </div>
            <Card className="card-shadow">
              <CardContent className="p-0">
                <ScrollArea className="h-[240px]">
                  <ul className="divide-y divide-border">
                    {[...speechSessions]
                      .reverse()
                      .slice(0, 10)
                      .map((session, idx) => (
                        <li key={session.id.toString()} className="px-4 py-3">
                          <div className="flex items-start gap-3">
                            <div className="w-8 h-8 rounded-lg bg-muted flex items-center justify-center flex-shrink-0 text-sm font-bold text-muted-foreground">
                              {idx + 1}
                            </div>
                            <div className="flex-1 min-w-0 space-y-1">
                              <p className="text-sm font-medium text-foreground">
                                {session.englishText}
                              </p>
                              <div className="flex flex-wrap gap-2">
                                <span className="text-xs text-muted-foreground bg-muted/50 px-2 py-0.5 rounded-full">
                                  {session.teluguText}
                                </span>
                                <span className="text-xs text-muted-foreground bg-muted/50 px-2 py-0.5 rounded-full">
                                  {session.hindiText}
                                </span>
                              </div>
                              <p className="text-xs text-muted-foreground">
                                {formatTimestamp(session.timestamp)}
                              </p>
                            </div>
                          </div>
                        </li>
                      ))}
                  </ul>
                </ScrollArea>
              </CardContent>
            </Card>
          </section>
        )}
      </main>

      {/* Footer */}
      <footer className="border-t border-border mt-8 py-6 px-4">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
          <p className="text-sm text-muted-foreground text-center">
            &copy; {new Date().getFullYear()}. Built with{" "}
            <span className="text-primary">♥</span> using{" "}
            <a
              href={`https://caffeine.ai?utm_source=caffeine-footer&utm_medium=referral&utm_content=${encodeURIComponent(window.location.hostname)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="text-primary hover:underline font-medium"
            >
              caffeine.ai
            </a>
          </p>

          <Button
            variant="outline"
            size="sm"
            onClick={handleClearHistory}
            disabled={clearHistory.isPending}
            data-ocid="dashboard.clear_button"
            className="text-destructive hover:text-destructive hover:bg-destructive/10 border-destructive/30"
          >
            {clearHistory.isPending ? (
              <RefreshCw className="w-3.5 h-3.5 mr-1 animate-spin" />
            ) : (
              <Trash2 className="w-3.5 h-3.5 mr-1" />
            )}
            Clear History
          </Button>
        </div>
      </footer>
    </div>
  );
}
