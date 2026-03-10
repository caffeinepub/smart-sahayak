import Time "mo:core/Time";
import Array "mo:core/Array";
import Text "mo:core/Text";
import Iter "mo:core/Iter";
import Nat "mo:core/Nat";
import List "mo:core/List";
import Int "mo:core/Int";
import Order "mo:core/Order";
import Runtime "mo:core/Runtime";

actor {
  // Types
  type SpeechSession = {
    id : Nat;
    timestamp : Int;
    rawText : Text;
    englishText : Text;
    teluguText : Text;
    hindiText : Text;
  };

  type ActivityEvent = {
    id : Nat;
    timestamp : Int;
    activity : Text;
    confidence : Nat;
  };

  // Lists to store sessions and events
  let speechSessions = List.empty<SpeechSession>();
  let activityEvents = List.empty<ActivityEvent>();

  var nextSpeechId = 1;
  var nextActivityId = 1;

  module SpeechSession {
    public func compareByTimestampDesc(a : SpeechSession, b : SpeechSession) : Order.Order {
      Int.compare(b.timestamp, a.timestamp);
    };
  };

  module ActivityEvent {
    public func compareByTimestampDesc(a : ActivityEvent, b : ActivityEvent) : Order.Order {
      Int.compare(b.timestamp, a.timestamp);
    };
  };

  // Save speech result
  public shared ({ caller }) func saveSpeechResult(rawText : Text, englishText : Text, teluguText : Text, hindiText : Text) : async Nat {
    let session : SpeechSession = {
      id = nextSpeechId;
      timestamp = Time.now();
      rawText;
      englishText;
      teluguText;
      hindiText;
    };
    speechSessions.add(session);
    nextSpeechId += 1;
    session.id;
  };

  // Get last 20 speech sessions
  public query ({ caller }) func getSpeechSessions() : async [SpeechSession] {
    let sorted = speechSessions.toArray().sort(SpeechSession.compareByTimestampDesc);
    sorted.sliceToArray(0, Nat.min(20, sorted.size()));
  };

  // Save activity event
  public shared ({ caller }) func saveActivityEvent(activity : Text, confidence : Nat) : async Nat {
    let event : ActivityEvent = {
      id = nextActivityId;
      timestamp = Time.now();
      activity;
      confidence;
    };
    activityEvents.add(event);
    nextActivityId += 1;
    event.id;
  };

  // Get last 30 activity events
  public query ({ caller }) func getActivityEvents() : async [ActivityEvent] {
    let sorted = activityEvents.toArray().sort(ActivityEvent.compareByTimestampDesc);
    sorted.sliceToArray(0, Nat.min(30, sorted.size()));
  };

  // Clear all history
  public shared ({ caller }) func clearHistory() : async () {
    speechSessions.clear();
    activityEvents.clear();
    nextSpeechId := 1;
    nextActivityId := 1;
  };

  // Get translation phrases bank
  public query ({ caller }) func getTranslationPhrases() : async [(Text, Text, Text, Text)] {
    [
      (
        "How are you?",
        "నువ్వు ఎలా ఉన్నావ్?",
        "तुम कैसे हो?",
        "General greeting"
      ),
      (
        "Do you need help?",
        "మీకు సహాయం కావాలా?",
        "क्या आपको मदद चाहिए?",
        "Offer assistance"
      ),
      (
        "Are you hungry?",
        "నీవు ఆకలివేసినివా?",
        "क्या तुम भूखे हो?",
        "Check hunger"
      ),
      (
        "Let's take your medicine",
        "మనం నిన్న ముడివారం తీసుకుందాం",
        "चलो तुम्हरी दवा लें",
        "Medication reminder"
      ),
      (
        "Time to go for a walk",
        "నీవు వాకింగ్ కు వెళ్లటానికి సమయం వచ్చింది",
        "वॉक के लिए जाने का समय है",
        "Exercise prompt"
      ),
    ];
  };
};
