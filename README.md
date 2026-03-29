# Zero-Latency Tech Interview Simulator

A **voice-first web application** that simulates real-time technical interviews for full-stack web developers. Built with the RunAnywhere Web SDK, it runs entirely on-device using WebAssembly — no server calls, 100% private, zero latency.

## Overview

Practice technical interviews with an AI interviewer that adapts to your experience level. Currently running in **text-based mode** for optimal performance and debugging. The AI interviewer uses on-device Large Language Models (LLM) powered by LiquidAI LFM2.

> **Note**: Voice features (STT, TTS, VAD) are temporarily disabled to test core LLM logic without audio processing overhead.

## Key Features

### Text-Based Interface (Current Mode)
- **Real-time conversation** through text input/output
- **Zero latency** - all processing happens on-device
- **Privacy-first** - your interview responses never leave your browser
- **Debug-friendly** - Easy to test and validate LLM behavior

### AI Interviewer Capabilities

### Multiple Difficulty Levels
- **Junior (0-2 years)** - Focus on fundamentals and basic concepts
- **Mid-Level (2-5 years)** - Practical experience and best practices
- **Senior (5+ years)** - System architecture and complex problem-solving

### Technical Focus Areas
- **Frontend** - React, TypeScript, CSS, performance, accessibility
- **Backend** - Node.js, databases, APIs, authentication, security
- **Full-Stack** - End-to-end development and integration
- **Algorithms** - Data structures and problem-solving
- **System Design** - Architecture, scalability, distributed systems
- **Behavioral** - Past experiences and soft skills

### Interview Features
- **Contextual Questions** - AI interviewer remembers conversation history
- **Follow-up Questions** - Probes deeper based on your answers
- **Natural Flow** - Professional, conversational interview experience
- **Session Management** - Pause, resume, or end interviews anytime
- **Conversation History** - Review your complete interview transcript
- **Question Tracking** - See how many questions have been asked

## Quick Start

```bash
npm install
npm run dev
```

Open [http://localhost:5174](http://localhost:5174) and start your first interview!

**First Time Setup:**
- Models are downloaded automatically on first use
- All models are cached in your browser's storage for offline use
- Initial model download takes a few minutes (one-time only)

## How It Works

### Technology Stack
```
RunAnywhere Web SDK
└── LLM (Language Model) - LiquidAI LFM2 350M

Voice Features (Temporarily Disabled):
├── VAD (Voice Activity Detection) - Silero VAD v5
├── STT (Speech-to-Text) - Whisper Tiny English
└── TTS (Text-to-Speech) - Piper US English Voice
```

### Interview Flow (Text Mode)
1. **Select Settings** - Choose difficulty level and focus area
2. **Start Interview** - LLM loads and AI greets you with first question
3. **Type Your Answer** - Enter your response in the text box
4. **Submit** - Press Enter or click Submit
5. **AI Responds** - LLM generates contextual follow-up question
6. **Continue** - Natural back-and-forth text conversation
7. **Review** - See full transcript when complete

## Code Example

```typescript
import { VoicePipeline, ModelManager } from '@runanywhere/web';
import { VAD, AudioCapture } from '@runanywhere/web-onnx';

// Load all required models
await ModelManager.loadModel('silero-vad-v5', { coexist: true });
await ModelManager.loadModel('sherpa-onnx-whisper-tiny.en', { coexist: true });
await ModelManager.loadModel('lfm2-350m-q4_k_m', { coexist: true });
await ModelManager.loadModel('vits-piper-en_US-lessac-medium', { coexist: true });

// Set up voice pipeline
const pipeline = new VoicePipeline();
const mic = new AudioCapture({ sampleRate: 16000 });

// Listen for speech
VAD.onSpeechActivity((activity) => {
  if (activity === SpeechActivity.Ended) {
    const segment = VAD.popSpeechSegment();
    if (segment) {
      // Process the complete turn: STT -> LLM -> TTS
      pipeline.processTurn(segment.samples, {
        systemPrompt: 'You are a technical interviewer...',
        maxTokens: 80,
      });
    }
  }
});

mic.start((chunk) => VAD.processSamples(chunk));
```

## Project Structure

```
src/
├── main.tsx                    # React root
├── App.tsx                     # Tab navigation with Interview tab
├── runanywhere.ts              # SDK init + model catalog
├── workers/
│   └── vlm-worker.ts          # VLM Web Worker entry
├── hooks/
│   └── useModelLoader.ts      # Shared model download/load hook
├── components/
│   ├── InterviewSimulator.tsx  # Main interview component
│   ├── ChatTab.tsx            # LLM streaming chat
│   ├── VisionTab.tsx          # Camera + VLM inference
│   ├── VoiceTab.tsx           # Full voice pipeline demo
│   ├── ToolsTab.tsx           # Function calling demo
│   └── ModelBanner.tsx        # Download progress UI
└── styles/
    └── index.css              # Dark theme + interview styles
```

## Interview Features in Detail

### Adaptive Questioning
The AI interviewer maintains conversation context and adapts questions based on:
- Your selected difficulty level
- Your chosen focus area
- Previous answers in the conversation
- Natural follow-up patterns

### System Prompts
Each difficulty/category combination has a tailored system prompt:

**Junior Frontend Example:**
```
You are interviewing a junior-level developer (0-2 years experience).
Ask fundamental questions about React, TypeScript, CSS, and basic concepts.
Be encouraging and provide hints when needed.
```

**Senior System Design Example:**
```
You are interviewing a senior developer (5+ years experience).
Ask about high-level architecture, scalability, distributed systems,
database design, and complex problem-solving.
Probe for depth and breadth of knowledge.
```

### Conversation Management
- **Pause/Resume** - Take breaks without losing context
- **End Anytime** - Stop and review transcript
- **Question Counter** - Track interview progress
- **Live Transcript** - See what you said in real-time
- **History Sidebar** - Quick view of recent exchanges (desktop)

## Demo & Screenshots

### Setup Screen
Choose your experience level and focus area before starting:
- 3 difficulty levels: Junior, Mid-Level, Senior
- 6 technical areas: Frontend, Backend, Full-Stack, Algorithms, System Design, Behavioral

### Active Interview
- Animated voice orb with audio level visualization
- Real-time transcription display
- Question counter and interview metadata
- Pause/End controls

### Interview Complete
- Full conversation transcript
- Summary statistics
- Option to start new interview

## Technical Architecture

### On-Device AI Models

All AI inference runs locally in your browser via WebAssembly:

| Model | Purpose | Size | Framework |
|-------|---------|------|-----------|
| Silero VAD v5 | Voice Activity Detection | ~5 MB | ONNX/sherpa-onnx |
| Whisper Tiny EN | Speech-to-Text | ~105 MB | ONNX/sherpa-onnx |
| LFM2 350M | Language Generation | ~250 MB | GGUF/llama.cpp |
| Piper TTS (Lessac) | Text-to-Speech | ~65 MB | ONNX/sherpa-onnx |

**Total:** ~425 MB (cached after first download)

### Performance
- **STT Latency:** ~500ms for typical answers
- **LLM Generation:** 10-30 tokens/second (device-dependent)
- **TTS Synthesis:** Real-time or faster
- **Voice Turn:** 2-5 seconds total latency
- **Privacy:** 100% on-device, zero data transmitted

### Browser Compatibility

| Feature | Requirement |
|---------|-------------|
| Browser | Chrome 96+, Edge 96+ (recommended: 120+) |
| WebAssembly | Required |
| SharedArrayBuffer | Required (via COOP/COEP headers) |
| OPFS | Required (for model caching) |
| RAM | 2GB minimum, 4GB+ recommended |

## Development

### Prerequisites
```bash
Node.js 18+
npm or yarn
Modern browser (Chrome 120+ recommended)
```

### Installation
```bash
# Clone repository
git clone <repository-url>
cd Zero-latency-simulator

# Install dependencies
npm install

# Start dev server
npm run dev
```

### Build for Production
```bash
npm run build
```

The `dist/` folder will contain the optimized production build.

## Deployment

### Required HTTP Headers

For multi-threaded WebAssembly support, your hosting platform must serve these headers:

```
Cross-Origin-Opener-Policy: same-origin
Cross-Origin-Embedder-Policy: credentialless
```

### Vercel (Included Configuration)

The project includes `vercel.json` with the correct headers:

```bash
npm run build
npx vercel --prod
```

### Netlify

Create `public/_headers`:

```
/*
  Cross-Origin-Opener-Policy: same-origin
  Cross-Origin-Embedder-Policy: credentialless
```

### Other Platforms

Ensure your static host serves the required COOP/COEP headers on all responses.

## Customization

### Adding Custom Interview Categories

Edit `src/components/InterviewSimulator.tsx`:

```typescript
type QuestionCategory = 
  | 'frontend' 
  | 'backend' 
  | 'fullstack' 
  | 'algorithms' 
  | 'system-design' 
  | 'behavioral'
  | 'devops'  // Add new category
  | 'security'; // Add another

// Update categoryContext in getSystemPrompt()
const categoryContext = {
  // ... existing categories
  devops: 'Focus on: CI/CD, Docker, Kubernetes, cloud platforms, monitoring...',
  security: 'Focus on: OWASP, authentication, encryption, secure coding...',
};
```

### Adjusting Interview Behavior

Modify system prompts in `getSystemPrompt()`:

```typescript
// Make interviews longer
systemPrompt: `...After 5-6 questions, provide feedback...`

// Increase response length
maxTokens: 100, // Up from 80

// Adjust creativity
temperature: 0.9, // Higher = more creative
```

### Using Different Models

Edit `src/runanywhere.ts` to swap models:

```typescript
// Use larger LLM for better responses
{
  id: 'lfm2-1.2b-tool-q4_k_m',
  name: 'LFM2 1.2B Tool Q4_K_M',
  repo: 'LiquidAI/LFM2-1.2B-Tool-GGUF',
  files: ['LFM2-1.2B-Tool-Q4_K_M.gguf'],
  framework: LLMFramework.LlamaCpp,
  modality: ModelCategory.Language,
  memoryRequirement: 800_000_000,
}
```

## Troubleshooting

### Models Not Downloading
- Check browser console for errors
- Ensure stable internet connection
- Clear browser cache and reload
- Try different browser (Chrome 120+ recommended)

### Voice Not Working
- Allow microphone permissions
- Check if mic is working in browser settings
- Ensure no other app is using the microphone
- Try refreshing the page

### Poor Performance
- Use Chrome/Edge 120+ for best performance
- Close other tabs/applications
- Ensure 4GB+ RAM available
- Consider using smaller models (LFM2 350M instead of 1.2B)

### Cross-Origin Isolation Errors
- Verify COOP/COEP headers are set correctly
- Check Network tab in DevTools
- For local dev, Vite handles this automatically
- For production, ensure hosting platform serves headers

## Use Cases

### For Job Seekers
- Practice for real technical interviews
- Build confidence with voice communication
- Get comfortable with common interview questions
- Try different difficulty levels as you progress

### For Bootcamp Students
- Reinforce learning through practice
- Identify knowledge gaps
- Practice explaining technical concepts
- Build interview skills early

### For Career Changers
- Assess your current skill level
- Focus on specific technical areas
- Track improvement over time
- Prepare for career transitions

### For Educators
- Assess student knowledge
- Provide practice resources
- Supplement curriculum
- Identify teaching opportunities

## Privacy & Security

### 100% On-Device
- All AI processing happens in your browser
- No data sent to external servers
- No API keys required
- Works offline after initial model download

### Data Storage
- Models cached in browser OPFS (Origin Private File System)
- Conversation history stored only in memory
- No persistent interview data saved
- Clear cache to remove all data

## Future Enhancements

Potential features for future versions:
- [ ] Interview performance scoring
- [ ] Personalized feedback on answers
- [ ] Custom question banks
- [ ] Multiple language support
- [ ] Export interview transcripts
- [ ] Practice coding challenges with voice
- [ ] Mock pair programming sessions
- [ ] Interview analytics and insights

## Contributing

Contributions are welcome! Areas for improvement:
- Additional interview categories
- More nuanced system prompts
- Performance optimizations
- UI/UX enhancements
- Better feedback mechanisms
- Extended browser support

## Resources & Documentation

- [RunAnywhere Web SDK Docs](https://docs.runanywhere.ai)
- [RunAnywhere npm Package](https://www.npmjs.com/package/@runanywhere/web)
- [SDK GitHub Repository](https://github.com/RunanywhereAI/runanywhere-sdks)
- [Web SDK Introduction](https://docs.runanywhere.ai/web/introduction)
- [Voice Pipeline API](https://docs.runanywhere.ai/web/voice-agent)

## Credits

Built with:
- [RunAnywhere Web SDK](https://docs.runanywhere.ai) - On-device AI inference
- [React 19](https://react.dev) - UI framework
- [TypeScript](https://www.typescriptlang.org) - Type safety
- [Vite](https://vitejs.dev) - Build tool
- [LiquidAI LFM2](https://www.liquid.ai) - Language models
- [Whisper](https://github.com/openai/whisper) - Speech recognition
- [Piper TTS](https://github.com/rhasspy/piper) - Voice synthesis
- [Silero VAD](https://github.com/snakers4/silero-vad) - Voice detection

## License

MIT
