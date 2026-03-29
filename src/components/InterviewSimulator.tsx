import { useState, useRef, useCallback, useEffect } from 'react';
import { ModelCategory, ModelManager, AudioCapture, AudioPlayback, SpeechActivity } from '@runanywhere/web';
import { VAD } from '@runanywhere/web-onnx';
import { useModelLoader } from '../hooks/useModelLoader';
import { ModelBanner } from './ModelBanner';

type InterviewState = 'setup' | 'loading-models' | 'ready' | 'interviewing' | 'listening' | 'processing' | 'speaking' | 'completed';
type DifficultyLevel = 'junior' | 'mid' | 'senior';
type QuestionCategory = 'frontend' | 'backend' | 'fullstack' | 'algorithms' | 'system-design' | 'behavioral';

interface ConversationTurn {
  speaker: 'interviewer' | 'candidate';
  text: string;
  timestamp: Date;
}

// Helper function to clean text for TTS
function cleanTextForTTS(text: string): string {
  return text
    .replace(/\*/g, '')
    .replace(/[""]/g, '"')
    .replace(/['']/g, "'")
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/([^.!?])$/, '$1.');
}

// Mock technical questions array - MUST be outside component to prevent re-creation
const MOCK_TECHNICAL_QUESTIONS = [
  "Hi! Let's start. Can you explain how closures work in JavaScript?",
  "Great answer. What's the difference between let and const in JavaScript?",
  "Interesting. How would you handle state management in a large React application?",
  "Good point. Can you describe the difference between useEffect and useLayoutEffect?",
  "Nice explanation. What is semantic HTML and why is it important?",
  "Excellent. How do database indexes improve query performance?",
  "That makes sense. Can you explain the key principles of RESTful API design?",
  "Very good. What are React hooks and how do they differ from class components?",
  "Impressive. How would you optimize the performance of a slow web application?",
  "Great insight. Can you describe the differences between SQL and NoSQL databases?",
];

export function InterviewSimulator() {
  // Load all required models
  const llmLoader = useModelLoader(ModelCategory.Language, true);
  const sttLoader = useModelLoader(ModelCategory.SpeechRecognition, true);
  const ttsLoader = useModelLoader(ModelCategory.SpeechSynthesis, true);
  const vadLoader = useModelLoader(ModelCategory.Audio, true);

  // Interview state
  const [interviewState, setInterviewState] = useState<InterviewState>('setup');
  const [difficulty, setDifficulty] = useState<DifficultyLevel>('mid');
  const [category, setCategory] = useState<QuestionCategory>('fullstack');
  const [conversationHistory, setConversationHistory] = useState<ConversationTurn[]>([]);
  const [currentTranscript, setCurrentTranscript] = useState('');
  const [currentResponse, setCurrentResponse] = useState('');
  const [audioLevel, setAudioLevel] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [questionCount, setQuestionCount] = useState(0);
  const [lastGenStats, setLastGenStats] = useState<{ tokens: number; speed: number } | null>(null);
  const [useMockLLM, setUseMockLLM] = useState(true); // Default to mock mode for testing
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);

  // Refs
  const micRef = useRef<AudioCapture | null>(null);
  const vadUnsub = useRef<(() => void) | null>(null);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      console.log('[Voice] Cleaning up microphone and VAD');
      micRef.current?.stop();
      vadUnsub.current?.();
    };
  }, []);

  // Debug: Log when question index changes
  useEffect(() => {
    console.log('[Mock] Question index changed to:', currentQuestionIndex);
  }, [currentQuestionIndex]);

  // Get optimized system prompt (under 100 tokens)
  const getSystemPrompt = useCallback((): string => {
    const level = {
      junior: 'junior dev (0-2 yrs)',
      mid: 'mid-level dev (2-5 yrs)',
      senior: 'senior dev (5+ yrs)',
    }[difficulty];

    return `You are interviewing a ${level} for ${category}. Ask ONE short question. Keep it under 20 words.`;
  }, [difficulty, category]);

  // Mock LLM response getter - uses global constant array
  const getMockLLMResponse = useCallback((): string => {
    console.log('[Mock] Current question index:', currentQuestionIndex);
    console.log('[Mock] Total questions available:', MOCK_TECHNICAL_QUESTIONS.length);

    // Check if we've reached the end of questions
    if (currentQuestionIndex >= MOCK_TECHNICAL_QUESTIONS.length) {
      console.log('[Mock] Reached end of questions - concluding interview');
      return 'Thank you for your time. That concludes our mock interview. You did great!';
    }

    // Get current question from the constant array
    const question = MOCK_TECHNICAL_QUESTIONS[currentQuestionIndex];
    console.log('[Mock] Returning question', currentQuestionIndex + 1, 'of', MOCK_TECHNICAL_QUESTIONS.length);
    
    return question;
  }, [currentQuestionIndex]);

  // Generate LLM response (real or mock)
  const generateLLMResponse = useCallback(async (prompt: string, isFirstQuestion: boolean = false): Promise<{
    text: string;
    tokensUsed: number;
    tokensPerSecond: number;
  }> => {
    if (useMockLLM) {
      // Mock mode - instant response with 2 second delay
      console.log('[LLM] Using MOCK mode (2 second delay, then instant response)');
      console.log('[LLM] Prompt:', prompt);
      
      const mockText = getMockLLMResponse();
      
      console.log('[LLM] Mock response will be:', mockText);
      console.log('[LLM] Waiting 2 seconds to simulate processing...');
      
      // Wait 2 seconds to simulate processing
      await new Promise(resolve => setTimeout(resolve, 2000));
      
      console.log('[LLM] Mock response ready:', mockText);
      console.log('[LLM] Mock tokens:', mockText.split(' ').length);
      
      // Increment question index for next time using previous state callback
      console.log('[Mock] Incrementing question index from', currentQuestionIndex, 'to', currentQuestionIndex + 1);
      setCurrentQuestionIndex(prev => {
        console.log('[Mock] State update: prev =', prev, ', next =', prev + 1);
        return prev + 1;
      });
      
      return {
        text: mockText,
        tokensUsed: mockText.split(' ').length,
        tokensPerSecond: 999, // Instant after delay
      };
    } else {
      // Real LLM mode - COMPLETELY DISABLED FOR TESTING
      console.log('[LLM] Real LLM mode is DISABLED for testing');
      console.log('[LLM] Falling back to mock response...');
      
      // COMPLETELY COMMENTED OUT - DO NOT USE REAL LLM
      /*
      const { TextGeneration } = await import('@runanywhere/web-llamacpp');
      
      const llmStartTime = performance.now();
      const result = await TextGeneration.generate(prompt, {
        systemPrompt: getSystemPrompt(),
        maxTokens: 30,
        temperature: 0.7,
      });
      const llmTime = performance.now() - llmStartTime;
      
      return {
        text: result.text,
        tokensUsed: result.tokensUsed || 0,
        tokensPerSecond: result.tokensPerSecond || 0,
      };
      */
      
      // Use mock instead
      const mockText = getMockLLMResponse();
      await new Promise(resolve => setTimeout(resolve, 2000));
      
      // Increment question index for next time using previous state callback
      console.log('[Mock] Incrementing question index from', currentQuestionIndex);
      setCurrentQuestionIndex(prev => {
        console.log('[Mock] State update: prev =', prev, ', next =', prev + 1);
        return prev + 1;
      });
      
      return {
        text: mockText,
        tokensUsed: mockText.split(' ').length,
        tokensPerSecond: 999,
      };
    }
  }, [useMockLLM, getMockLLMResponse, currentQuestionIndex]);

  // Ensure all models are loaded
  const ensureModels = useCallback(async (): Promise<boolean> => {
    setInterviewState('loading-models');
    setError(null);

    console.log('[Models] Loading required models...');
    console.log('[Models] Mock LLM mode:', useMockLLM ? 'ENABLED (LLM skipped)' : 'DISABLED (but still using mock)');
    
    // ALWAYS skip LLM loading for now - it's too slow for testing
    // Only load VAD, STT, TTS
    console.log('[Models] Skipping LLM model loading for fast testing');
    const modelsToLoad = [
      vadLoader.ensure(), 
      sttLoader.ensure(), 
      ttsLoader.ensure()
    ];

    const results = await Promise.all(modelsToLoad);

    if (results.every(Boolean)) {
      console.log('[Models] All required models loaded successfully (LLM skipped)');
      setInterviewState('ready');
      return true;
    }

    setError('Failed to load one or more models. Please try again.');
    setInterviewState('setup');
    return false;
  }, [vadLoader, sttLoader, ttsLoader, useMockLLM]);

  // Optimized TTS playback with efficient buffer handling
  const speakText = useCallback(async (text: string): Promise<void> => {
    try {
      const cleanedText = cleanTextForTTS(text);
      console.log('[TTS] Starting speech synthesis');
      console.log('[TTS] Text to speak:', cleanedText);

      setInterviewState('speaking');

      const { TTS } = await import('@runanywhere/web-onnx');
      
      const startTime = performance.now();
      const audio = await TTS.synthesize(cleanedText, { speed: 1.0 });
      const synthTime = performance.now() - startTime;
      
      console.log('[TTS] Audio synthesized in', synthTime.toFixed(0), 'ms');
      console.log('[TTS] Audio details:', {
        duration: audio.durationMs + 'ms',
        sampleRate: audio.sampleRate + 'Hz',
        samples: audio.audioData.length,
        size: (audio.audioData.length * 4 / 1024).toFixed(1) + 'KB'
      });
      
      // Create player with optimized settings
      const player = new AudioPlayback({ 
        sampleRate: audio.sampleRate,
        volume: 1.0 
      });
      
      console.log('[TTS] Starting audio playback...');
      const playStartTime = performance.now();
      
      await player.play(audio.audioData, audio.sampleRate);
      
      const playTime = performance.now() - playStartTime;
      console.log('[TTS] Playback completed in', playTime.toFixed(0), 'ms');
      
      player.dispose();
      console.log('[TTS] Audio resources released');
      
    } catch (err) {
      console.error('[TTS] Error in speech synthesis:', err);
      throw err;
    }
  }, []);

  // Start listening with VAD
  const startListening = useCallback(async () => {
    try {
      setCurrentTranscript('');
      setInterviewState('listening');

      console.log('[STT] Initializing microphone...');
      const mic = new AudioCapture({ sampleRate: 16000 });
      micRef.current = mic;

      console.log('[VAD] Resetting VAD state');
      VAD.reset();

      console.log('[VAD] Setting up speech activity detection');
      vadUnsub.current = VAD.onSpeechActivity((activity) => {
        if (activity === SpeechActivity.Started) {
          console.log('[VAD] Speech started - candidate is speaking');
        } else if (activity === SpeechActivity.Ongoing) {
          console.log('[VAD] Speech ongoing...');
        } else if (activity === SpeechActivity.Ended) {
          console.log('[VAD] Speech ended - processing audio');
          const segment = VAD.popSpeechSegment();
          if (segment && segment.samples.length > 1600) {
            console.log('[VAD] Valid speech segment captured:', {
              duration: (segment.samples.length / 16000).toFixed(2) + 's',
              samples: segment.samples.length
            });
            processVoiceResponse(segment.samples);
          } else {
            console.log('[VAD] Speech segment too short, ignoring');
          }
        }
      });

      await mic.start(
        (chunk: Float32Array) => { 
          VAD.processSamples(chunk); 
        },
        (level: number) => { 
          setAudioLevel(level); 
        }
      );

      console.log('[STT] Microphone started - listening for speech');
      
    } catch (err) {
      console.error('[STT] Error starting microphone:', err);
      setError(err instanceof Error ? err.message : String(err));
      setInterviewState('interviewing');
    }
  }, []);

  // Process voice response through STT -> LLM -> TTS pipeline
  const processVoiceResponse = useCallback(async (audioData: Float32Array) => {
    console.log('[Pipeline] Starting voice processing pipeline');
    
    // Stop microphone
    console.log('[STT] Stopping microphone');
    micRef.current?.stop();
    vadUnsub.current?.();
    setAudioLevel(0);
    
    setInterviewState('processing');
    setCurrentTranscript('');
    setCurrentResponse('');

    try {
      // Step 1: Speech-to-Text
      console.log('[STT] Starting transcription...');
      const { STT } = await import('@runanywhere/web-onnx');
      
      const sttStartTime = performance.now();
      const transcription = await STT.transcribe(audioData);
      const sttTime = performance.now() - sttStartTime;
      
      console.log('[STT] Transcription completed in', sttTime.toFixed(0), 'ms');
      console.log('[STT] Transcribed text:', transcription.text);
      console.log('[STT] Confidence:', (transcription.confidence * 100).toFixed(1) + '%');

      const candidateText = transcription.text.trim();
      if (!candidateText) {
        console.log('[STT] Empty transcription, restarting listening');
        await startListening();
        return;
      }

      setCurrentTranscript(candidateText);

      // Add to conversation history
      setConversationHistory(prev => [...prev, {
        speaker: 'candidate',
        text: candidateText,
        timestamp: new Date(),
      }]);

      // Step 2: Generate response with LLM (real or mock)
      console.log('[LLM] Generating response...');
      
      const llmResult = await generateLLMResponse(
        `Answer: ${candidateText}\n\nAsk next question.`,
        false
      );

      const responseText = llmResult.text;

      setLastGenStats({
        tokens: llmResult.tokensUsed,
        speed: llmResult.tokensPerSecond,
      });

      setCurrentResponse(responseText);

      // Add to conversation history
      setConversationHistory(prev => [...prev, {
        speaker: 'interviewer',
        text: responseText,
        timestamp: new Date(),
      }]);
      setQuestionCount(prev => prev + 1);

      // Step 3: Text-to-Speech
      await speakText(responseText);

      // Check if this was the final question
      const shouldEndInterview = currentQuestionIndex > MOCK_TECHNICAL_QUESTIONS.length;
      
      if (shouldEndInterview) {
        console.log('[Interview] Reached end of mock questions - ending interview');
        setTimeout(() => {
          micRef.current?.stop();
          vadUnsub.current?.();
          setInterviewState('completed');
          setAudioLevel(0);
        }, 1000); // Give 1 second after final message
        return;
      }

      // Step 4: Resume listening
      console.log('[Pipeline] Voice pipeline completed successfully');
      console.log('[Pipeline] Total time:', (performance.now() - sttStartTime).toFixed(0), 'ms');
      await startListening();

    } catch (err) {
      console.error('[Pipeline] Error in voice processing:', err);
      setError(err instanceof Error ? err.message : String(err));
      setInterviewState('interviewing');
    }
  }, [getSystemPrompt, speakText, startListening, currentQuestionIndex]);

  // Start the interview
  const startInterview = useCallback(async () => {
    setConversationHistory([]);
    setCurrentTranscript('');
    setCurrentResponse('');
    setQuestionCount(0);
    setCurrentQuestionIndex(0); // Reset question index
    setError(null);

    console.log('[Interview] Starting interview');
    console.log('[Interview] Difficulty:', difficulty);
    console.log('[Interview] Category:', category);
    console.log('[Interview] Question index reset to 0');

    // Check if models are loaded (always skip LLM check - using mock)
    const anyMissing = !ModelManager.getLoadedModel(ModelCategory.Audio)
      || !ModelManager.getLoadedModel(ModelCategory.SpeechRecognition)
      || !ModelManager.getLoadedModel(ModelCategory.SpeechSynthesis);
    // Note: LLM is intentionally skipped for testing

    if (anyMissing) {
      const ok = await ensureModels();
      if (!ok) return;
    }

    setInterviewState('interviewing');

    // Generate and speak first question
    await generateAndSpeakFirstQuestion();
  }, [difficulty, category, ensureModels]);

  // Generate first question and speak it
  const generateAndSpeakFirstQuestion = useCallback(async () => {
    try {
      setInterviewState('processing');
      setCurrentResponse('');

      console.log('[Interview] Generating first question...');
      
      const llmResult = await generateLLMResponse(
        'Say hi and ask first question.',
        true
      );

      const responseText = llmResult.text;
      console.log('[Interview] First question generated:', responseText);

      setLastGenStats({
        tokens: llmResult.tokensUsed,
        speed: llmResult.tokensPerSecond,
      });

      setCurrentResponse(responseText);
      setConversationHistory([{
        speaker: 'interviewer',
        text: responseText,
        timestamp: new Date(),
      }]);
      setQuestionCount(1);

      // Speak the first question
      await speakText(responseText);
      
      // Start listening for candidate's response
      await startListening();

    } catch (err) {
      console.error('[Interview] Error starting interview:', err);
      setError(err instanceof Error ? err.message : String(err));
      setInterviewState('ready');
    }
  }, [generateLLMResponse, speakText, startListening]);

  // End interview
  const endInterview = useCallback(() => {
    console.log('[Interview] Ending interview');
    micRef.current?.stop();
    vadUnsub.current?.();
    setInterviewState('completed');
    setAudioLevel(0);
  }, []);

  // Reset to setup
  const resetInterview = useCallback(() => {
    console.log('[Interview] Resetting to setup');
    setConversationHistory([]);
    setCurrentTranscript('');
    setCurrentResponse('');
    setQuestionCount(0);
    setCurrentQuestionIndex(0); // Reset question index
    setError(null);
    setLastGenStats(null);
    setInterviewState('setup');
  }, []);

  // Check which models are still loading (always skip LLM)
  const pendingLoaders = [
    { label: 'VAD', loader: vadLoader },
    { label: 'STT', loader: sttLoader },
    { label: 'TTS', loader: ttsLoader },
  ].filter((l) => l.loader.state !== 'ready');

  return (
    <div className="tab-panel interview-panel">
      {/* Model loading banner */}
      {pendingLoaders.length > 0 && interviewState === 'setup' && (
        <ModelBanner
          state={pendingLoaders[0].loader.state}
          progress={pendingLoaders[0].loader.progress}
          error={pendingLoaders[0].loader.error}
          onLoad={ensureModels}
          label={`Voice Models (${pendingLoaders.map((l) => l.label).join(', ')})`}
        />
      )}

      {error && (
        <div className="model-banner">
          <span className="error-text">{error}</span>
        </div>
      )}

      {/* Setup Screen */}
      {interviewState === 'setup' && (
        <div className="interview-setup">
          <h2>Tech Interview Simulator</h2>
          <p className="subtitle">Practice voice-based interviews with AI</p>

          {/* Mock LLM Toggle */}
          <div className="mock-llm-toggle">
            <label className="toggle-container">
              <input
                type="checkbox"
                checked={useMockLLM}
                onChange={(e) => setUseMockLLM(e.target.checked)}
              />
              <span className="toggle-label">
                {useMockLLM ? '⚡ Mock LLM Mode (Fast - 2s delay)' : '🤖 Real LLM Mode (DISABLED)'}
              </span>
            </label>
            <p className="toggle-hint">
              {useMockLLM 
                ? 'Using pre-written responses with 2 second delay. Perfect for testing voice pipeline!' 
                : '⚠️ Real LLM is disabled for testing. Voice pipeline will still use mock responses.'}
            </p>
          </div>

          <div className="setup-options">
            <div className="option-group">
              <label>Difficulty Level</label>
              <div className="button-group">
                <button
                  className={difficulty === 'junior' ? 'active' : ''}
                  onClick={() => setDifficulty('junior')}
                >
                  Junior (0-2 yrs)
                </button>
                <button
                  className={difficulty === 'mid' ? 'active' : ''}
                  onClick={() => setDifficulty('mid')}
                >
                  Mid-Level (2-5 yrs)
                </button>
                <button
                  className={difficulty === 'senior' ? 'active' : ''}
                  onClick={() => setDifficulty('senior')}
                >
                  Senior (5+ yrs)
                </button>
              </div>
            </div>

            <div className="option-group">
              <label>Focus Area</label>
              <div className="button-group">
                <button
                  className={category === 'frontend' ? 'active' : ''}
                  onClick={() => setCategory('frontend')}
                >
                  Frontend
                </button>
                <button
                  className={category === 'backend' ? 'active' : ''}
                  onClick={() => setCategory('backend')}
                >
                  Backend
                </button>
                <button
                  className={category === 'fullstack' ? 'active' : ''}
                  onClick={() => setCategory('fullstack')}
                >
                  Full-Stack
                </button>
              </div>
              <div className="button-group">
                <button
                  className={category === 'algorithms' ? 'active' : ''}
                  onClick={() => setCategory('algorithms')}
                >
                  Algorithms
                </button>
                <button
                  className={category === 'system-design' ? 'active' : ''}
                  onClick={() => setCategory('system-design')}
                >
                  System Design
                </button>
                <button
                  className={category === 'behavioral' ? 'active' : ''}
                  onClick={() => setCategory('behavioral')}
                >
                  Behavioral
                </button>
              </div>
            </div>

            <button
              className="btn btn-primary btn-lg start-interview-btn"
              onClick={startInterview}
              disabled={pendingLoaders.length > 0}
            >
              Start Voice Interview
            </button>
          </div>
        </div>
      )}

      {/* Loading Models */}
      {interviewState === 'loading-models' && (
        <div className="interview-loading">
          <div className="spinner" />
          <h3>Preparing Interview...</h3>
          <p>Loading AI models (VAD, STT, TTS only - LLM skipped for testing)</p>
        </div>
      )}

      {/* Ready State */}
      {interviewState === 'ready' && (
        <div className="interview-ready">
          <h3>Ready to Start</h3>
          <p>Click below to begin your {difficulty}-level {category} interview</p>
          <button className="btn btn-primary" onClick={startInterview}>
            Begin Voice Interview
          </button>
        </div>
      )}

      {/* Active Interview - Voice Mode */}
      {(interviewState === 'interviewing' || interviewState === 'listening' || 
        interviewState === 'processing' || interviewState === 'speaking') && (
        <div className="interview-active">
          {/* Voice Visualizer */}
          <div className="interview-orb-container">
            <div 
              className="interview-orb" 
              data-state={interviewState}
              style={{ '--level': audioLevel } as React.CSSProperties}
            >
              <div className="interview-orb-inner" />
            </div>

            <p className="interview-status">
              {interviewState === 'interviewing' && 'Interview in progress...'}
              {interviewState === 'listening' && 'Listening to your answer...'}
              {interviewState === 'processing' && 'Processing your response...'}
              {interviewState === 'speaking' && 'Interviewer speaking...'}
            </p>

            <div className="interview-info">
              <span className="question-count">Question {questionCount}</span>
              <span className="interview-meta">{difficulty} • {category}</span>
              {useMockLLM && <span className="mock-badge">⚡ MOCK</span>}
              {lastGenStats && (
                <span className="gen-stats" title="Last generation performance">
                  {useMockLLM ? '⚡ Instant' : `⚡ ${lastGenStats.tokens} tok @ ${lastGenStats.speed.toFixed(1)} tok/s`}
                </span>
              )}
            </div>
          </div>

          {/* Current Transcript */}
          {currentTranscript && (
            <div className="current-transcript">
              <h4>Your Answer:</h4>
              <p>{currentTranscript}</p>
            </div>
          )}

          {/* Current Response */}
          {currentResponse && (
            <div className="current-response">
              <h4>Interviewer:</h4>
              <p>{currentResponse}</p>
            </div>
          )}

          {/* Control Button */}
          <div className="interview-controls">
            <button className="btn btn-danger" onClick={endInterview}>
              End Interview
            </button>
          </div>
        </div>
      )}

      {/* Completed State */}
      {interviewState === 'completed' && (
        <div className="interview-completed">
          <h2>Interview Complete</h2>
          <div className="interview-summary">
            <p>Questions Asked: <strong>{questionCount}</strong></p>
            <p>Difficulty: <strong>{difficulty}</strong></p>
            <p>Category: <strong>{category}</strong></p>
            {lastGenStats && (
              <p>Avg Speed: <strong>{lastGenStats.speed.toFixed(1)} tok/s</strong></p>
            )}
          </div>

          <h3>Full Conversation</h3>
          <div className="conversation-log">
            {conversationHistory.map((turn, idx) => (
              <div key={idx} className={`conversation-turn ${turn.speaker}`}>
                <strong>{turn.speaker === 'interviewer' ? 'Interviewer' : 'You'}:</strong>
                <p>{turn.text}</p>
                <span className="timestamp">{turn.timestamp.toLocaleTimeString()}</span>
              </div>
            ))}
          </div>

          <button className="btn btn-primary btn-lg" onClick={resetInterview}>
            Start New Interview
          </button>
        </div>
      )}

      {/* Conversation History Sidebar */}
      {conversationHistory.length > 0 && 
       (interviewState === 'interviewing' || interviewState === 'listening' || 
        interviewState === 'processing' || interviewState === 'speaking') && (
        <div className="conversation-sidebar">
          <h4>Recent Exchanges</h4>
          <div className="conversation-log-compact">
            {conversationHistory.slice(-4).map((turn, idx) => (
              <div key={idx} className={`turn-compact ${turn.speaker}`}>
                <strong>{turn.speaker === 'interviewer' ? 'Q' : 'A'}:</strong>
                <span>{turn.text.substring(0, 50)}{turn.text.length > 50 ? '...' : ''}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
