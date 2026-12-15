// @ts-nocheck
import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  Play,
  Pause,
  Repeat,
  Pencil,
  Undo2,
  Trash2,
  Plus,
  Maximize,
  Minimize,
  Link as LinkIcon,
  Scissors,
  Check,
  RotateCcw,
  RotateCw,
  Download,
  Upload,
  Eye,
  Clock,
  Tag,
  Layers,
  AlertCircle,
  Sparkles,
  ChevronRight,
  SlidersHorizontal,
  Share2,
  ExternalLink,
  Copy,
  Video,
  Square
} from 'lucide-react';

// ============================================================================
// 1. CONSTANTES & CONFIGURATION
// ============================================================================

const COLORS = [
  { hex: '#facc15', name: 'Jaune tactique' },
  { hex: '#ef4444', name: 'Rouge alerte' },
  { hex: '#3b82f6', name: 'Bleu équipe' },
  { hex: '#22c55e', name: 'Vert espace' },
  { hex: '#ffffff', name: 'Blanc pur' },
];

const PLAYBACK_RATES = [0.25, 0.5, 0.75, 1, 1.5, 2];

const PRESET_TAGS = [
  'Transition offensive',
  'Pressing haut',
  'Bloc défensif',
  'Coup de pied arrêté',
  'Occasion / But',
  'Sortie de balle',
];

const DEMO_VIDEOS = [
  {
    label: 'Analyse Tactique Football',
    id: 'M7lc1UVf-VE',
  },
  {
    label: 'Match & Mouvements Collectifs',
    id: 'aqz-KE-bpKQ',
  },
];

// ============================================================================
// 2. FONCTIONS UTILITAIRES
// ============================================================================

/**
 * Extrait l'identifiant YouTube (11 caractères) depuis n'importe quel format d'URL
 * (watch, youtu.be, live, shorts, embed) ou directement depuis l'ID.
 */
function extractYouTubeId(input) {
  if (!input) return null;
  const trimmed = input.trim();
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) return trimmed;
  const regExp =
    /(?:youtube\.com\/(?:watch\?v=|embed\/|v\/|live\/|shorts\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/;
  const match = trimmed.match(regExp);
  return match ? match[1] : null;
}

/**
 * Extrait également les paramètres temporels (?t= ou ?start= / &end=) d'une URL YouTube
 */
function extractYouTubeParams(input) {
  const id = extractYouTubeId(input);
  if (!id) return null;
  let start = null;
  let end = null;
  try {
    const urlObj = new URL(input.startsWith('http') ? input.trim() : `https://youtu.be/${input.trim()}`);
    const tParam = urlObj.searchParams.get('t') || urlObj.searchParams.get('start');
    const endParam = urlObj.searchParams.get('end');
    if (tParam) start = parseInt(tParam.replace('s', ''), 10) || 0;
    if (endParam) end = parseInt(endParam.replace('s', ''), 10) || null;
  } catch {
    // Ignorer si ce n'est pas une URL complète
  }
  return { id, start, end };
}

/**
 * Formate un temps en secondes vers MM:SS.d
 */
function formatTime(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00.0';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  const tenths = Math.floor((seconds % 1) * 10);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
}

/**
 * Convertit une couleur hexadécimale en RGBA pour les remplissages translucides
 */
function hexToRgba(hex, alpha) {
  const clean = hex.replace('#', '');
  const bigint = parseInt(clean, 16);
  const r = (bigint >> 16) & 255;
  const g = (bigint >> 8) & 255;
  const b = bigint & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

// ============================================================================
// 3. COMPOSANT PRINCIPAL
// ============================================================================

export default function App() {
  // --- État Lecteur YouTube ---
  const [urlInput, setUrlInput] = useState('');
  const [videoId, setVideoId] = useState('M7lc1UVf-VE');
  const [ytReady, setYtReady] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playerError, setPlayerError] = useState(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [toastMessage, setToastMessage] = useState(null);

  // --- État Séquençage & Playlist ---
  const [sequences, setSequences] = useState([
    {
      id: 'seq-demo-1',
      title: 'Séquence d’ouverture & placement',
      startTime: 2.0,
      endTime: 9.5,
      tag: 'Sortie de balle',
    },
  ]);
  const [activeSequenceId, setActiveSequenceId] = useState(null);
  const [isLooping, setIsLooping] = useState(true);
  const [isPlaylistMode, setIsPlaylistMode] = useState(false);
  const [filterTag, setFilterTag] = useState('ALL');

  const [draftIn, setDraftIn] = useState(null);
  const [draftOut, setDraftOut] = useState(null);
  const [seqTitle, setSeqTitle] = useState('');
  const [seqTag, setSeqTag] = useState(PRESET_TAGS[0]);
  const [clipModalSeq, setClipModalSeq] = useState(null);

  // --- État Capture Vidéo (Screen Recording de l'extrait + dessins) ---
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeqId, setRecordingSeqId] = useState(null);
  const mediaRecorderRef = useRef(null);
  const recordedChunksRef = useRef([]);
  const captureStreamRef = useRef(null);
  // N'autorise l'arrêt sur le timecode Out qu'après le vrai événement PLAYING de YouTube.
  const capturePlaybackStartedRef = useRef(false);

  // --- État Télestration (Canvas Tactique) ---
  const [isDrawMode, setIsDrawMode] = useState(false);
  const [activeTool, setActiveTool] = useState('arrow'); // 'arrow' | 'freehand' | 'player' | 'polygon'
  const [activeColor, setActiveColor] = useState(COLORS[0].hex);
  const [annotationDuration, setAnnotationDuration] = useState(3.5);
  const [annotations, setAnnotations] = useState([]);
  const [draftShape, setDraftShape] = useState(null);
  const [polyPoints, setPolyPoints] = useState([]);

  // --- Références DOM & API ---
  const playerRef = useRef(null);
  const ytContainerRef = useRef(null);
  const stageWrapperRef = useRef(null);
  const canvasRef = useRef(null);
  const fullscreenWrapperRef = useRef(null);
  const fileInputRef = useRef(null);

  // Notification éphémère non-bloquante
  const showToast = useCallback((msg) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 3000);
  }, []);

  // ==========================================================================
  // 4. INITIALISATION DE L'API YOUTUBE IFRAME
  // ==========================================================================

  useEffect(() => {
    let isMounted = true;

    const createPlayer = () => {
      if (!isMounted || !ytContainerRef.current) return;

      if (playerRef.current && typeof playerRef.current.destroy === 'function') {
        playerRef.current.destroy();
      }

      playerRef.current = new window.YT.Player(ytContainerRef.current, {
        videoId,
        width: '100%',
        height: '100%',
        playerVars: {
          modestbranding: 1,
          controls: 0,
          disablekb: 1,
          fs: 0,
          iv_load_policy: 3,
          rel: 0,
          playsinline: 1,
          enablejsapi: 1,
          origin: window.location.origin,
        },
        events: {
          onReady: (event) => {
            if (!isMounted) return;
            setYtReady(true);
            setPlayerError(null);
            setDuration(event.target.getDuration() || 0);
            event.target.setPlaybackRate(playbackRate);
          },
          onStateChange: (event) => {
            if (!isMounted) return;
            // 1 = PLAYING, 2 = PAUSED, 0 = ENDED
            setIsPlaying(event.data === 1);
            if (event.data === 1 && mediaRecorderRef.current?.state === 'recording') {
              capturePlaybackStartedRef.current = true;
            }
            if (event.data === 1 && playerRef.current?.getDuration) {
              setDuration(playerRef.current.getDuration());
            }
          },
          onError: (event) => {
            if (!isMounted) return;
            const code = event.data;
            if (code === 101 || code === 150) {
              setPlayerError(
                'Lecture bloquée : le propriétaire de cette vidéo YouTube interdit l’intégration externe.'
              );
            } else {
              setPlayerError(
                'Impossible de charger cette vidéo. Vérifiez le lien ou votre connexion.'
              );
            }
          },
        },
      });
    };

    if (window.YT && window.YT.Player) {
      createPlayer();
    } else {
      const existingScript = document.querySelector(
        'script[src="https://www.youtube.com/iframe_api"]'
      );
      if (!existingScript) {
        const tag = document.createElement('script');
        tag.src = 'https://www.youtube.com/iframe_api';
        document.body.appendChild(tag);
      }
      const prevCallback = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        if (prevCallback) prevCallback();
        createPlayer();
      };
    }

    return () => {
      isMounted = false;
    };
  }, [videoId]);

  // ==========================================================================
  // 5. BOUCLE DE SYNCHRONISATION (60 FPS) : TIMECODE, BOUCLE & PLAYLIST
  // ==========================================================================

  useEffect(() => {
    let frameId;

    const syncLoop = () => {
      const p = playerRef.current;
      if (p && typeof p.getCurrentTime === 'function') {
        const time = p.getCurrentTime();
        setCurrentTime(time);

        if (activeSequenceId) {
          const seqIndex = sequences.findIndex((s) => s.id === activeSequenceId);
          const seq = sequences[seqIndex];

          if (seq && time >= seq.endTime) {
            // Arrêt automatique de la capture vidéo à la fin de l'extrait
            if (
              isRecording &&
              recordingSeqId === seq.id &&
              capturePlaybackStartedRef.current &&
              time >= seq.startTime - 0.05
            ) {
              stopVideoCapture();
              p.pauseVideo();
            } else if (isPlaylistMode) {
              const nextSeq = sequences[seqIndex + 1];
              if (nextSeq) {
                setActiveSequenceId(nextSeq.id);
                p.seekTo(nextSeq.startTime, true);
              } else if (isLooping && sequences.length > 0) {
                setActiveSequenceId(sequences[0].id);
                p.seekTo(sequences[0].startTime, true);
              } else {
                p.pauseVideo();
                setIsPlaylistMode(false);
              }
            } else if (isLooping) {
              p.seekTo(seq.startTime, true);
            }
          }
        }
      }
      frameId = requestAnimationFrame(syncLoop);
    };

    frameId = requestAnimationFrame(syncLoop);
    return () => cancelAnimationFrame(frameId);
  }, [activeSequenceId, isLooping, isPlaylistMode, sequences, isRecording, recordingSeqId]);

  // ==========================================================================
  // 6. MOTEUR DE RENDU CANVAS HTML5 (TÉLESTRATION RESPONSIVE)
  // ==========================================================================

  const drawShapeOnContext = useCallback((ctx, shape, w, h, isDraft = false) => {
    ctx.save();
    ctx.strokeStyle = shape.color;
    ctx.fillStyle = shape.color;
    ctx.lineWidth = Math.max(3, w * 0.0045);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (isDraft) {
      ctx.setLineDash([8, 6]);
    }

    if (shape.type === 'arrow') {
      const [nx1, ny1, nx2, ny2] = shape.points;
      const x1 = nx1 * w;
      const y1 = ny1 * h;
      const x2 = nx2 * w;
      const y2 = ny2 * h;

      const angle = Math.atan2(y2 - y1, x2 - x1);
      const headLen = Math.max(14, w * 0.018);

      // Ligne principale (arrêtée légèrement avant la pointe)
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2 - headLen * 0.7 * Math.cos(angle), y2 - headLen * 0.7 * Math.sin(angle));
      ctx.stroke();

      // Pointe de flèche pleine
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.moveTo(x2, y2);
      ctx.lineTo(
        x2 - headLen * Math.cos(angle - Math.PI / 6),
        y2 - headLen * Math.sin(angle - Math.PI / 6)
      );
      ctx.lineTo(
        x2 - headLen * Math.cos(angle + Math.PI / 6),
        y2 - headLen * Math.sin(angle + Math.PI / 6)
      );
      ctx.closePath();
      ctx.fill();
    } else if (shape.type === 'freehand') {
      const pts = shape.points;
      if (pts.length >= 2) {
        ctx.beginPath();
        ctx.moveTo(pts[0] * w, pts[1] * h);
        for (let i = 2; i < pts.length; i += 2) {
          ctx.lineTo(pts[i] * w, pts[i + 1] * h);
        }
        ctx.stroke();
      }
    } else if (shape.type === 'player') {
      const cx = shape.cx * w;
      const cy = shape.cy * h;
      const rx = shape.rx * w;
      const ry = shape.ry * h;

      // Halo lumineux au sol façon diffusion TV
      ctx.fillStyle = hexToRgba(shape.color, 0.2);
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Anneau intérieur fin
      ctx.lineWidth = Math.max(1.5, w * 0.002);
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx * 0.72, ry * 0.72, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (shape.type === 'polygon') {
      const pts = shape.points;
      if (pts.length >= 4) {
        ctx.beginPath();
        ctx.moveTo(pts[0] * w, pts[1] * h);
        for (let i = 2; i < pts.length; i += 2) {
          ctx.lineTo(pts[i] * w, pts[i + 1] * h);
        }
        if (!isDraft) {
          ctx.closePath();
          ctx.fillStyle = hexToRgba(shape.color, 0.25);
          ctx.fill();
        }
        ctx.stroke();
      }
    }

    ctx.restore();
  }, []);

  // Redimensionnement automatique du canvas selon son conteneur (DevicePixelRatio inclus)
  useEffect(() => {
    const wrapper = stageWrapperRef.current;
    const canvas = canvasRef.current;
    if (!wrapper || !canvas) return;

    const updateCanvasSize = () => {
      const rect = wrapper.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      canvas.width = rect.width * dpr;
      canvas.height = rect.height * dpr;
    };

    updateCanvasSize();
    const observer = new ResizeObserver(updateCanvasSize);
    observer.observe(wrapper);
    return () => observer.disconnect();
  }, []);

  // Redessiner le canvas à chaque changement d'état ou de timecode
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const w = canvas.width / dpr;
    const h = canvas.height / dpr;

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, w, h);

    // 1. Annotations validées visibles au timecode courant
    const activeAnns = annotations.filter(
      (ann) => currentTime >= ann.startTime && currentTime <= ann.endTime
    );
    activeAnns.forEach((ann) => drawShapeOnContext(ctx, ann.shape, w, h, false));

    // 2. Forme en cours de glissement
    if (draftShape) {
      drawShapeOnContext(ctx, draftShape, w, h, true);
    }

    // 3. Polygone en cours de construction point par point
    if (polyPoints.length > 0) {
      drawShapeOnContext(
        ctx,
        { type: 'polygon', points: polyPoints, color: activeColor },
        w,
        h,
        true
      );
      // Poignées des sommets
      ctx.fillStyle = activeColor;
      for (let i = 0; i < polyPoints.length; i += 2) {
        ctx.beginPath();
        ctx.arc(polyPoints[i] * w, polyPoints[i + 1] * h, 5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();
  }, [annotations, currentTime, draftShape, polyPoints, activeColor, drawShapeOnContext]);

  // ==========================================================================
  // 7. GESTION DES INTERACTIONS SOURIS / STYLETS / TACTILE (POINTER EVENTS)
  // ==========================================================================

  const getNormalizedCoords = (e) => {
    const rect = canvasRef.current.getBoundingClientRect();
    const nx = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    const ny = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height));
    return { nx, ny, aspectRatio: rect.width / rect.height };
  };

  const commitShape = (shape) => {
    setAnnotations((prev) => [
      ...prev,
      {
        id: `ann-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        startTime: currentTime,
        endTime: currentTime + annotationDuration,
        shape,
      },
    ]);
  };

  const handlePointerDown = (e) => {
    if (!isDrawMode) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const { nx, ny } = getNormalizedCoords(e);

    if (activeTool === 'polygon') {
      setPolyPoints((prev) => [...prev, nx, ny]);
      return;
    }

    if (activeTool === 'arrow') {
      setDraftShape({ type: 'arrow', points: [nx, ny, nx, ny], color: activeColor });
    } else if (activeTool === 'freehand') {
      setDraftShape({ type: 'freehand', points: [nx, ny], color: activeColor });
    } else if (activeTool === 'player') {
      setDraftShape({
        type: 'player',
        cx: nx,
        cy: ny,
        rx: 0.025,
        ry: 0.018,
        color: activeColor,
      });
    }
  };

  const handlePointerMove = (e) => {
    if (!isDrawMode || !draftShape) return;
    const { nx, ny, aspectRatio } = getNormalizedCoords(e);

    if (draftShape.type === 'arrow') {
      setDraftShape({
        ...draftShape,
        points: [draftShape.points[0], draftShape.points[1], nx, ny],
      });
    } else if (draftShape.type === 'freehand') {
      setDraftShape({
        ...draftShape,
        points: [...draftShape.points, nx, ny],
      });
    } else if (draftShape.type === 'player') {
      const rx = Math.max(0.02, Math.abs(nx - draftShape.cx));
      const ry = rx * 0.42 * aspectRatio;
      setDraftShape({ ...draftShape, rx, ry });
    }
  };

  const handlePointerUp = (e) => {
    if (!isDrawMode || !draftShape) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    commitShape(draftShape);
    setDraftShape(null);
  };

  const closePolygon = () => {
    if (polyPoints.length >= 6) {
      commitShape({ type: 'polygon', points: polyPoints, color: activeColor });
    }
    setPolyPoints([]);
  };

  const handleUndo = useCallback(() => {
    if (polyPoints.length > 0) {
      setPolyPoints((prev) => prev.slice(0, -2));
      return;
    }
    setAnnotations((prev) => prev.slice(0, -1));
  }, [polyPoints.length]);

  // ==========================================================================
  // 8. RACCOURCIS CLAVIER PROFESSIONNELS
  // ==========================================================================

  useEffect(() => {
    const onKeyDown = (e) => {
      const tag = e.target.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        handleUndo();
      } else if (e.code === 'Space') {
        e.preventDefault();
        if (isDrawMode) {
          setIsDrawMode(false);
          playerRef.current?.playVideo();
        } else {
          isPlaying ? playerRef.current?.pauseVideo() : playerRef.current?.playVideo();
        }
      } else if (e.key.toLowerCase() === 'i') {
        setDraftIn(currentTime);
        showToast(`Point d'entrée fixé à ${formatTime(currentTime)}`);
      } else if (e.key.toLowerCase() === 'o') {
        setDraftOut(currentTime);
        showToast(`Point de sortie fixé à ${formatTime(currentTime)}`);
      } else if (e.key.toLowerCase() === 'd') {
        toggleDrawMode();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        playerRef.current?.seekTo(Math.max(0, currentTime - (e.shiftKey ? 0.1 : 2)), true);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        playerRef.current?.seekTo(currentTime + (e.shiftKey ? 0.1 : 2), true);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [currentTime, handleUndo, isDrawMode, isPlaying, showToast]);

  // ==========================================================================
  // 9. ACTIONS UTILISATEUR (URL, SÉQUENCES, EXPORT/IMPORT, PLEIN ÉCRAN)
  // ==========================================================================

  const handleLoadUrl = (e) => {
    e.preventDefault();
    const parsed = extractYouTubeParams(urlInput);
    if (!parsed) {
      setPlayerError('Lien YouTube invalide. Collez une URL YouTube standard, Live ou youtu.be.');
      return;
    }
    setPlayerError(null);
    setVideoId(parsed.id);
    setActiveSequenceId(null);
    setIsPlaylistMode(false);
    setDraftIn(parsed.start);
    setDraftOut(parsed.end);

    if (parsed.start !== null && parsed.end !== null && parsed.end > parsed.start) {
      const importedSeq = {
        id: `seq-url-${Date.now()}`,
        title: `Extrait importé (${formatTime(parsed.start)} - ${formatTime(parsed.end)})`,
        startTime: parsed.start,
        endTime: parsed.end,
        tag: PRESET_TAGS[0],
      };
      setSequences((prev) => [importedSeq, ...prev]);
      setActiveSequenceId(importedSeq.id);
      setIsLooping(true);
      showToast('Extrait YouTube importé et prêt en boucle');
    } else {
      showToast('Vidéo chargée avec succès');
    }
  };

  /**
   * Génère les liens d'extraction directe pour un clip (Embed temporisé + lien YouTube horodaté)
   */
  const getClipLinks = (seq) => {
    const startSec = Math.floor(seq.startTime);
    const endSec = Math.ceil(seq.endTime);
    return {
      embedUrl: `https://www.youtube.com/embed/${videoId}?start=${startSec}&end=${endSec}&autoplay=1&rel=0`,
      watchUrl: `https://youtu.be/${videoId}?t=${startSec}`,
      startSec,
      endSec,
    };
  };

  const copyToClipboard = (text, label) => {
    navigator.clipboard.writeText(text);
    showToast(`${label} copié dans le presse-papiers`);
  };

  /**
   * Arrête proprement la capture vidéo et déclenche le téléchargement du fichier
   */
  const stopVideoCapture = useCallback(() => {
    capturePlaybackStartedRef.current = false;
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      // Ne pas arrêter les pistes ici : MediaRecorder doit d'abord émettre son dernier bloc.
      recorder.stop();
    } else {
      captureStreamRef.current?.getTracks().forEach((track) => track.stop());
      captureStreamRef.current = null;
    }
    setIsRecording(false);
    setRecordingSeqId(null);
  }, []);

  /**
   * Enregistre toute la durée de la séquence, du timecode In au timecode Out.
   * L'enregistrement ne démarre qu'une fois le lecteur précisément positionné
   * au début : cela évite de perdre les premières images pendant le seek YouTube.
   */
  const startSequenceVideoCapture = async (seq) => {
    if (!navigator.mediaDevices?.getDisplayMedia) {
      setPlayerError('Votre navigateur ne supporte pas la capture vidéo d’écran (utilisez Chrome, Edge ou Firefox).');
      return;
    }
    if (!playerRef.current || !ytReady) {
      setPlayerError('Le lecteur vidéo n’est pas encore prêt. Réessayez dans quelques secondes.');
      return;
    }

    let stream;
    try {
      setPlayerError(null);
      setIsDrawMode(false);

      // Ouvrir la demande de partage immédiatement depuis le clic utilisateur.
      stream = await navigator.mediaDevices.getDisplayMedia({
        video: { displaySurface: 'browser', frameRate: { ideal: 30, max: 60 } },
        audio: true,
        preferCurrentTab: true,
      });
      captureStreamRef.current = stream;

      const [videoTrack] = stream.getVideoTracks();
      if (!videoTrack) throw new Error('NO_VIDEO_TRACK');

      // Recadrer strictement sur le lecteur. On refuse la capture pleine page
      // si Region Capture n'est pas disponible : elle inclurait l'interface.
      if (
        !window.CropTarget ||
        typeof window.CropTarget.fromElement !== 'function' ||
        typeof videoTrack.cropTo !== 'function' ||
        !stageWrapperRef.current
      ) {
        throw new Error('REGION_CAPTURE_UNAVAILABLE');
      }
      const cropTarget = await window.CropTarget.fromElement(stageWrapperRef.current);
      await videoTrack.cropTo(cropTarget);

      // Pré-roll : démarrer avant le point In, sans refaire de seek après
      // l'effacement des overlays. Le fichier sera découpé au point In par FFmpeg.
      // Les overlays déclenchés au lancement restent ainsi dans la partie supprimée.
      const preRollLead = 2.5;
      const captureStartTime = Math.max(0, seq.startTime - preRollLead);
      const preRollSeconds = seq.startTime - captureStartTime;
      capturePlaybackStartedRef.current = false;
      playerRef.current.pauseVideo();
      playerRef.current.seekTo(captureStartTime, true);
      const seekDeadline = Date.now() + 10000;
      let positioned = false;
      while (Date.now() < seekDeadline) {
        const time = playerRef.current.getCurrentTime?.() ?? 0;
        if (Math.abs(time - captureStartTime) <= 0.25) {
          positioned = true;
          break;
        }
        await new Promise((resolve) => window.setTimeout(resolve, 50));
      }
      if (!positioned) throw new Error('SEEK_TIMEOUT');

      // MediaRecorder produit un flux WebM continu depuis l'avant-In.
      // L'enregistrement démarre AVANT playVideo pour ne perdre aucune image.
      const mimeTypes = [
        'video/webm;codecs=vp9,opus',
        'video/webm;codecs=vp8,opus',
        'video/webm',
      ];
      const supportedMime = mimeTypes.find((type) => MediaRecorder.isTypeSupported(type)) || '';
      if (!supportedMime) throw new Error('NO_SUPPORTED_RECORDING_FORMAT');

      recordedChunksRef.current = [];
      const recorder = new MediaRecorder(stream, supportedMime ? { mimeType: supportedMime } : undefined);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) recordedChunksRef.current.push(event.data);
      };

      recorder.onerror = (event) => {
        const detail = event?.error?.message || event?.error?.name || 'erreur MediaRecorder non précisée';
        console.error('Erreur MediaRecorder pendant la capture:', event?.error || event);
        setPlayerError(`Échec de l’enregistrement vidéo : ${detail}. Vérifiez que l’onglet partagé reste ouvert et relancez la capture.`);
      };

      recorder.onstop = async () => {
        const webmBlob = new Blob(recordedChunksRef.current, { type: supportedMime || 'video/webm' });
        recordedChunksRef.current = [];
        mediaRecorderRef.current = null;
        capturePlaybackStartedRef.current = false;
        captureStreamRef.current?.getTracks().forEach((track) => track.stop());
        captureStreamRef.current = null;

        const safeTitle = (seq.title || 'sequence')
          .toLowerCase()
          .replace(/[^a-z0-9]+/gi, '-')
          .replace(/(^-|-$)/g, '');

        const downloadBlob = (blob, extension) => {
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `extrait-${safeTitle || 'sequence'}.${extension}`;
          document.body.appendChild(a);
          a.click();
          a.remove();
          window.setTimeout(() => URL.revokeObjectURL(url), 60000);
        };

        if (!webmBlob.size) {
          setPlayerError('Le fichier vidéo est vide. Vérifiez le partage de l’onglet puis réessayez.');
          setIsRecording(false);
          setRecordingSeqId(null);
          return;
        }

        setToastMessage('Préparation du convertisseur MP4…');
        let ffmpegInstance = null;
        const withTimeout = (promise, ms, label) => Promise.race([
          promise,
          new Promise((_, reject) => window.setTimeout(() => reject(new Error(`${label} : délai dépassé après ${Math.round(ms / 1000)} s`)), ms)),
        ]);
        try {
          const { FFmpeg } = await import('@ffmpeg/ffmpeg');
          const { fetchFile, toBlobURL } = await import('@ffmpeg/util');
          const ffmpeg = new FFmpeg();
          ffmpegInstance = ffmpeg;
          const targetDuration = Math.max(0.1, seq.endTime - seq.startTime);
          let lastReportedPercent = 0;
          ffmpeg.on('progress', ({ progress }) => {
            // Le WebM de MediaRecorder n'a souvent pas de durée dans ses métadonnées :
            // FFmpeg.wasm peut alors annoncer 0% même si l'encodage avance.
            const percent = Math.max(lastReportedPercent, Math.min(99, Math.round(progress * 100)));
            if (percent > lastReportedPercent) lastReportedPercent = percent;
            if (percent > 0) setToastMessage(`Conversion MP4 en cours… ${percent}%`);
          });
          ffmpeg.on('log', ({ message }) => {
            console.debug('[FFmpeg]', message);
            // Progression de secours calculée depuis le timecode de sortie dans les logs.
            const match = message.match(/time=(\\d{2}):(\\d{2}):(\\d{2}(?:\\.\\d+)?)/);
            if (match) {
              const encodedSeconds = Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3]);
              const percent = Math.max(1, Math.min(99, Math.floor((encodedSeconds / targetDuration) * 100)));
              if (percent > lastReportedPercent) {
                lastReportedPercent = percent;
                setToastMessage(`Conversion MP4 en cours… ${percent}%`);
              }
            }
          });
          // Charger les ressources séparément permet d'identifier une panne CDN/Worker.
          const coreBase = 'https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.10/dist/esm';
          setToastMessage('Chargement du moteur de conversion MP4…');
          const coreURL = await withTimeout(toBlobURL(`${coreBase}/ffmpeg-core.js`, 'text/javascript'), 45000, 'Chargement FFmpeg JS');
          const wasmURL = await withTimeout(toBlobURL(`${coreBase}/ffmpeg-core.wasm`, 'application/wasm'), 90000, 'Chargement FFmpeg WASM');
          await withTimeout(ffmpeg.load({ coreURL, wasmURL }), 90000, 'Initialisation FFmpeg');
          setToastMessage('Préparation de la vidéo pour conversion MP4…');
          await withTimeout((async () => {
            await ffmpeg.writeFile('sequence-input.webm', await fetchFile(webmBlob));
          })(), 60000, 'Préparation du fichier');
          setToastMessage('Encodage MP4 démarré… calcul de la progression');
          await withTimeout(ffmpeg.exec([
            '-i', 'sequence-input.webm',
            '-ss', preRollSeconds.toFixed(3),
            '-t', (seq.endTime - seq.startTime).toFixed(3),
            '-map', '0:v:0',
            '-map', '0:a?',
            '-c:v', 'libx264',
            '-preset', 'ultrafast',
            '-crf', '23',
            '-pix_fmt', 'yuv420p',
            '-c:a', 'aac',
            '-b:a', '128k',
            '-movflags', '+faststart',
            'sequence-output.mp4',
          ]), 180000, 'Encodage MP4');
          const output = await ffmpeg.readFile('sequence-output.mp4');
          const mp4Bytes = typeof output === 'string' ? new TextEncoder().encode(output) : output;
          const mp4Blob = new Blob([mp4Bytes], { type: 'video/mp4' });
          if (!mp4Blob.size) throw new Error('Le fichier MP4 généré est vide.');
          downloadBlob(mp4Blob, 'mp4');
          showToast('Séquence complète téléchargée en MP4');
        } catch (conversionError) {
          console.error('Conversion MP4 impossible :', conversionError);
          const detail = conversionError instanceof Error ? conversionError.message : String(conversionError);
          downloadBlob(webmBlob, 'webm');
          setPlayerError(`Conversion MP4 impossible : ${detail}. Le WebM original a été téléchargé en secours.`);
        } finally {
          try { ffmpegInstance?.terminate(); } catch (terminateError) { console.warn('Arrêt FFmpeg :', terminateError); }
          setIsRecording(false);
          setRecordingSeqId(null);
        }
      };

      videoTrack.onended = () => {
        if (mediaRecorderRef.current?.state === 'recording') stopVideoCapture();
      };

      setActiveSequenceId(seq.id);
      setIsPlaylistMode(false);
      setIsLooping(false);
      setRecordingSeqId(seq.id);
      setIsRecording(true);

      // Le point In est atteint pendant que l'enregistrement tourne déjà.
      // L'arrêt automatique n'est armé qu'à la confirmation PLAYING du lecteur.
      recorder.start(250);
      playerRef.current.playVideo();
      const playingDeadline = Date.now() + 8000;
      while (Date.now() < playingDeadline && playerRef.current.getPlayerState?.() !== 1) {
        await new Promise((resolve) => window.setTimeout(resolve, 50));
      }
      if (playerRef.current.getPlayerState?.() !== 1) throw new Error('PLAYBACK_START_TIMEOUT');
      capturePlaybackStartedRef.current = true;
      showToast('Pré-enregistrement actif : découpage automatique au point In et au point Out.');
    } catch (err) {
      stream?.getTracks().forEach((track) => track.stop());
      captureStreamRef.current = null;
      mediaRecorderRef.current = null;
      capturePlaybackStartedRef.current = false;
      setIsRecording(false);
      setRecordingSeqId(null);
      if (err?.name === 'NotAllowedError') return;
      if (err?.message === 'SEEK_TIMEOUT') {
        setPlayerError('Le lecteur n’a pas atteint précisément le début de la séquence. Réessayez.');
      } else if (err?.message === 'REGION_CAPTURE_UNAVAILABLE') {
        setPlayerError('Le recadrage automatique du lecteur n’est pas disponible dans ce navigateur. Utilisez une version récente de Chrome ou Edge.');
      } else {
        setPlayerError(`Impossible de démarrer la capture : ${err?.message || 'erreur inconnue'}. Vérifiez le partage de l’onglet puis réessayez.`);
      }
    }
  };

  const toggleDrawMode = () => {
    if (!isDrawMode && playerRef.current) {
      playerRef.current.pauseVideo();
      setCurrentTime(playerRef.current.getCurrentTime());
    }
    setDraftShape(null);
    setPolyPoints([]);
    setIsDrawMode((prev) => !prev);
  };

  const toggleFullscreen = () => {
    if (!fullscreenWrapperRef.current) return;
    if (!document.fullscreenElement) {
      fullscreenWrapperRef.current.requestFullscreen().then(() => setIsFullscreen(true));
    } else {
      document.exitFullscreen().then(() => setIsFullscreen(false));
    }
  };

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const handleAddSequence = (e) => {
    e.preventDefault();
    if (draftIn === null || draftOut === null || draftOut <= draftIn) return;

    const newSeq = {
      id: `seq-${Date.now()}`,
      title: seqTitle.trim() || `Action #${sequences.length + 1}`,
      startTime: draftIn,
      endTime: draftOut,
      tag: seqTag,
    };

    setSequences((prev) => [...prev, newSeq].sort((a, b) => a.startTime - b.startTime));
    setDraftIn(null);
    setDraftOut(null);
    setSeqTitle('');
    showToast('Séquence ajoutée à la playlist');
  };

  const playSequence = (seq, playlist = false) => {
    setActiveSequenceId(seq.id);
    setIsPlaylistMode(playlist);
    setIsLooping(true);
    setIsDrawMode(false);
    if (playerRef.current) {
      playerRef.current.seekTo(seq.startTime, true);
      playerRef.current.playVideo();
    }
  };

  const handleExportSession = () => {
    const payload = {
      version: '1.0',
      exportedAt: new Date().toISOString(),
      videoId,
      sequences,
      annotations,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `analyse-tactique-${videoId}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Analyse exportée en JSON');
  };

  const handleImportSession = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const data = JSON.parse(evt.target.result);
        if (data.videoId) setVideoId(data.videoId);
        if (Array.isArray(data.sequences)) setSequences(data.sequences);
        if (Array.isArray(data.annotations)) setAnnotations(data.annotations);
        setActiveSequenceId(null);
        showToast('Session d’analyse importée');
      } catch {
        setPlayerError('Le fichier JSON sélectionné est invalide.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const filteredSequences =
    filterTag === 'ALL' ? sequences : sequences.filter((s) => s.tag === filterTag);

  // ==========================================================================
  // 10. RENDU DE L'INTERFACE
  // ==========================================================================

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans selection:bg-blue-600 selection:text-white">
      {/* Notification Toast */}
      {toastMessage && (
        <div className="fixed bottom-5 right-5 z-50 bg-slate-900 border border-blue-500/60 text-slate-100 px-4 py-2.5 rounded-xl shadow-2xl flex items-center gap-2 text-sm animate-fade-in">
          <Sparkles className="w-4 h-4 text-blue-400 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* MODALE D'EXTRACTION & PARTAGE DE CLIP YOUTUBE */}
      {clipModalSeq && (() => {
        const links = getClipLinks(clipModalSeq);
        return (
          <div
            onClick={() => setClipModalSeq(null)}
            className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-slate-900 border border-slate-700 rounded-2xl max-w-lg w-full p-5 shadow-2xl flex flex-col gap-4"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-blue-950 text-blue-300 border border-blue-800/60">
                    Extraction d’extrait YouTube
                  </span>
                  <h3 className="text-base font-bold text-white mt-1.5">{clipModalSeq.title}</h3>
                  <p className="text-xs font-mono text-slate-400 mt-0.5">
                    Segment : {formatTime(clipModalSeq.startTime)} → {formatTime(clipModalSeq.endTime)} ({(clipModalSeq.endTime - clipModalSeq.startTime).toFixed(1)}s)
                  </p>
                </div>
                <button
                  onClick={() => setClipModalSeq(null)}
                  className="text-xs text-slate-400 hover:text-white px-2 py-1 rounded bg-slate-800 cursor-pointer"
                >
                  Fermer
                </button>
              </div>

              {/* Lien d'extrait isolé (Start -> End) */}
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-semibold text-slate-300">
                  Lien direct de l’extrait isolé (début {links.startSec}s → fin {links.endSec}s)
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    readOnly
                    value={links.embedUrl}
                    className="flex-1 bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs font-mono text-slate-300 focus:outline-none"
                  />
                  <button
                    onClick={() => copyToClipboard(links.embedUrl, 'Lien de l’extrait isolé')}
                    className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white cursor-pointer shrink-0"
                  >
                    <Copy className="w-3.5 h-3.5" /> Copier
                  </button>
                  <a
                    href={links.embedUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    title="Ouvrir l'extrait dans un nouvel onglet"
                    className="flex items-center justify-center px-2.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200"
                  >
                    <ExternalLink className="w-4 h-4" />
                  </a>
                </div>
              </div>

              {/* Lien YouTube horodaté classique */}
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-semibold text-slate-300">
                  Lien YouTube horodaté (démarrage à {links.startSec}s)
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    readOnly
                    value={links.watchUrl}
                    className="flex-1 bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs font-mono text-slate-300 focus:outline-none"
                  />
                  <button
                    onClick={() => copyToClipboard(links.watchUrl, 'Lien YouTube horodaté')}
                    className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 cursor-pointer shrink-0"
                  >
                    <Copy className="w-3.5 h-3.5" /> Copier
                  </button>
                </div>
              </div>

              <p className="text-[11px] text-slate-500 bg-slate-950/80 border border-slate-800/80 rounded-lg p-2.5 leading-relaxed">
                Astuce : Vous pouvez coller directement un lien contenant <code className="text-slate-300">?start=...&amp;end=...</code> dans la barre du haut pour recharger automatiquement cet extrait dans le studio.
              </p>
            </div>
          </div>
        );
      })()}

      {/* BARRE SUPÉRIEURE : IMPORT URL & EXPORT SESSION */}
      <header className="bg-slate-900/90 backdrop-blur border-b border-slate-800 px-4 py-3 sticky top-0 z-30">
        <div className="max-w-[1600px] mx-auto flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Logo & Titre */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-blue-600 to-emerald-500 flex items-center justify-center shadow-lg shadow-blue-950">
                <Layers className="w-5 h-5 text-white" />
              </div>
              <div>
                <h1 className="text-base font-bold tracking-tight text-white leading-tight">
                  TactikLab <span className="text-blue-400 font-medium">Studio</span>
                </h1>
                <p className="text-[11px] text-slate-400">
                  Séquençage YouTube / Live & Télestration Sportive
                </p>
              </div>
            </div>

            {/* Boutons Export/Import sur mobile */}
            <div className="flex lg:hidden items-center gap-1.5">
              <button
                onClick={handleExportSession}
                title="Exporter l'analyse (JSON)"
                className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300"
              >
                <Download className="w-4 h-4" />
              </button>
              <button
                onClick={() => fileInputRef.current?.click()}
                title="Importer une analyse (JSON)"
                className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300"
              >
                <Upload className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Barre de saisie URL YouTube + Démos */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 flex-1 max-w-2xl">
            <form onSubmit={handleLoadUrl} className="flex flex-1 gap-2">
              <div className="relative flex-1">
                <LinkIcon className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  placeholder="Collez un lien YouTube ou Live (ex: https://youtu.be/...)"
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg pl-9 pr-3 py-2 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-blue-500 transition"
                />
              </div>
              <button
                type="submit"
                className="bg-blue-600 hover:bg-blue-500 active:scale-[0.99] px-4 py-2 rounded-lg text-sm font-semibold text-white transition cursor-pointer shrink-0"
              >
                Charger
              </button>
            </form>

            {/* Sélecteur rapide de démo */}
            <div className="flex items-center gap-1.5">
              {DEMO_VIDEOS.map((demo, i) => (
                <button
                  key={demo.id}
                  type="button"
                  onClick={() => {
                    setVideoId(demo.id);
                    setUrlInput(`https://youtu.be/${demo.id}`);
                    setPlayerError(null);
                    showToast(`Démo ${i + 1} chargée`);
                  }}
                  className="px-2.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-300 transition cursor-pointer whitespace-nowrap"
                >
                  Démo {i + 1}
                </button>
              ))}
            </div>
          </div>

          {/* Export / Import Desktop */}
          <div className="hidden lg:flex items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept=".json"
              onChange={handleImportSession}
              className="hidden"
            />
            <button
              onClick={() => fileInputRef.current?.click()}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 transition cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" /> Importer
            </button>
            <button
              onClick={handleExportSession}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 transition cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" /> Exporter JSON
            </button>
          </div>
        </div>
      </header>

      {/* Alerte d'erreur éventuelle */}
      {playerError && (
        <div className="max-w-[1600px] w-full mx-auto px-4 pt-4">
          <div className="bg-red-950/80 border border-red-700/80 text-red-200 px-4 py-3 rounded-xl flex items-center justify-between gap-3 text-sm">
            <div className="flex items-center gap-2.5">
              <AlertCircle className="w-5 h-5 text-red-400 shrink-0" />
              <span>{playerError}</span>
            </div>
            <button
              onClick={() => setPlayerError(null)}
              className="text-xs underline text-red-300 hover:text-white cursor-pointer"
            >
              Fermer
            </button>
          </div>
        </div>
      )}

      {/* CONTENU PRINCIPAL */}
      <main className="flex-1 max-w-[1600px] w-full mx-auto p-4 grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* ==================================================================
            COLONNE GAUCHE (8 cols) : LECTEUR VIDÉO + CANVAS TACTIQUE
           ================================================================== */}
        <section className="xl:col-span-8 flex flex-col gap-4">
          <div
            ref={fullscreenWrapperRef}
            className={`flex flex-col bg-slate-900 border border-slate-800 overflow-hidden shadow-xl ${
              isFullscreen ? 'w-screen h-screen rounded-none' : 'rounded-2xl'
            }`}
          >
            {/* BARRE D'OUTILS DE TÉLESTRATION */}
            <div className="flex flex-wrap items-center justify-between gap-2 px-3 sm:px-4 py-2.5 bg-slate-900 border-b border-slate-800">
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                <button
                  onClick={toggleDrawMode}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition cursor-pointer ${
                    isDrawMode
                      ? 'bg-amber-400 text-slate-950 shadow-md shadow-amber-500/20'
                      : 'bg-blue-600 hover:bg-blue-500 text-white'
                  }`}
                >
                  <Pencil className="w-3.5 h-3.5" />
                  {isDrawMode ? 'Terminer dessin (D)' : 'Annoter l’action (D)'}
                </button>

                {isDrawMode && (
                  <>
                    <div className="h-5 w-px bg-slate-700 mx-0.5 hidden sm:block" />

                    {/* Outils géométriques */}
                    {[
                      { id: 'arrow', label: 'Flèche' },
                      { id: 'freehand', label: 'Crayon' },
                      { id: 'player', label: 'Joueur' },
                      { id: 'polygon', label: 'Zone' },
                    ].map((tool) => (
                      <button
                        key={tool.id}
                        onClick={() => {
                          setPolyPoints([]);
                          setActiveTool(tool.id);
                        }}
                        className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer ${
                          activeTool === tool.id
                            ? 'bg-slate-700 text-white ring-1 ring-amber-400'
                            : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                        }`}
                      >
                        {tool.label}
                      </button>
                    ))}

                    {/* Bouton validation polygone */}
                    {activeTool === 'polygon' && polyPoints.length >= 6 && (
                      <button
                        onClick={closePolygon}
                        className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" /> Fermer zone
                      </button>
                    )}

                    {/* Palette couleurs */}
                    <div className="flex items-center gap-1.5 px-2 py-1 bg-slate-950 rounded-lg border border-slate-800">
                      {COLORS.map((c) => (
                        <button
                          key={c.hex}
                          onClick={() => setActiveColor(c.hex)}
                          title={c.name}
                          style={{ backgroundColor: c.hex }}
                          className={`w-4 h-4 sm:w-5 sm:h-5 rounded-full transition cursor-pointer ${
                            activeColor === c.hex
                              ? 'scale-115 ring-2 ring-white ring-offset-1 ring-offset-slate-950'
                              : 'opacity-80 hover:opacity-100'
                          }`}
                        />
                      ))}
                    </div>

                    {/* Durée d'affichage du schéma */}
                    <div className="hidden md:flex items-center gap-1 bg-slate-950 px-2 py-1 rounded-lg border border-slate-800 text-xs text-slate-300">
                      <Clock className="w-3 h-3 text-slate-400" />
                      <select
                        value={annotationDuration}
                        onChange={(e) => setAnnotationDuration(Number(e.target.value))}
                        className="bg-transparent focus:outline-none text-xs cursor-pointer"
                        title="Durée d'affichage du schéma"
                      >
                        <option value={2} className="bg-slate-900">2s</option>
                        <option value={3.5} className="bg-slate-900">3.5s</option>
                        <option value={5} className="bg-slate-900">5s</option>
                        <option value={8} className="bg-slate-900">8s</option>
                      </select>
                    </div>

                    {/* Annuler */}
                    <button
                      onClick={handleUndo}
                      disabled={annotations.length === 0 && polyPoints.length === 0}
                      title="Annuler (Ctrl+Z)"
                      className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-35 text-slate-200 cursor-pointer"
                    >
                      <Undo2 className="w-4 h-4" />
                    </button>
                  </>
                )}
              </div>

              {/* Timecode & Plein Écran */}
              <div className="flex items-center gap-2 ml-auto">
                <span className="font-mono text-xs sm:text-sm bg-slate-950 px-2.5 py-1 rounded-lg text-amber-400 border border-slate-800">
                  {formatTime(currentTime)}
                </span>
                <button
                  onClick={toggleFullscreen}
                  title="Plein écran unifié (Vidéo + Dessins)"
                  className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
                >
                  {isFullscreen ? (
                    <Minimize className="w-4 h-4" />
                  ) : (
                    <Maximize className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            {/* ZONE VIDÉO + OVERLAY CANVAS */}
            <div
              ref={stageWrapperRef}
              className={`relative w-full bg-black select-none overflow-hidden ${
                isFullscreen ? 'flex-1' : 'aspect-video'
              }`}
            >
              {/* Couche 1 : Lecteur YouTube */}
              <div className={`absolute inset-0 z-10 ${isRecording ? 'pointer-events-none' : ''}`}>
                <div ref={ytContainerRef} className="w-full h-full" />
              </div>

              {/* Couche 2 : Canvas Tactique Superposé */}
              <canvas
                ref={canvasRef}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onDoubleClick={activeTool === 'polygon' ? closePolygon : undefined}
                className={`absolute inset-0 z-20 w-full h-full touch-none ${
                  isRecording ? 'opacity-0 pointer-events-none' : isDrawMode ? 'pointer-events-auto cursor-crosshair' : 'pointer-events-none'
                }`}
              />

              {/* Indicateur visuel discret en mode dessin */}
              {isDrawMode && (
                <div className="absolute top-3 left-3 z-30 pointer-events-none bg-amber-400/95 text-slate-950 text-[11px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-md shadow">
                  Mode Télestration •{' '}
                  {activeTool === 'polygon'
                    ? 'Cliquez pour placer les sommets (Double-clic pour fermer)'
                    : 'Maintenez et glissez sur la vidéo'}
                </div>
              )}

            </div>

            {/* BARRE DE CONTRÔLE VIDÉO & RALENTIS */}
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 bg-slate-900 border-t border-slate-800">
              {/* Contrôles transport */}
              <div className="flex items-center gap-1.5 sm:gap-2">
                <button
                  onClick={() =>
                    isPlaying
                      ? playerRef.current?.pauseVideo()
                      : playerRef.current?.playVideo()
                  }
                  disabled={!ytReady}
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-xs sm:text-sm font-semibold text-white transition cursor-pointer"
                >
                  {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                  {isPlaying ? 'Pause' : 'Lecture'}
                </button>

                <button
                  onClick={() =>
                    playerRef.current?.seekTo(Math.max(0, currentTime - 5), true)
                  }
                  title="Reculer de 5 secondes"
                  className="flex items-center gap-1 px-2.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-300 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> -5s
                </button>

                <button
                  onClick={() => playerRef.current?.seekTo(currentTime + 5, true)}
                  title="Avancer de 5 secondes"
                  className="flex items-center gap-1 px-2.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-300 cursor-pointer"
                >
                  +5s <RotateCw className="w-3.5 h-3.5" />
                </button>

                <button
                  onClick={() => {
                    playerRef.current?.pauseVideo();
                    playerRef.current?.seekTo(currentTime + 0.04, true);
                  }}
                  title="Image suivante (+1 frame)"
                  className="hidden sm:flex items-center gap-1 px-2.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-mono text-slate-300 cursor-pointer"
                >
                  +1f
                </button>
              </div>

              {/* Sélecteur de vitesse de lecture */}
              <div className="flex items-center gap-1 overflow-x-auto">
                <SlidersHorizontal className="w-3.5 h-3.5 text-slate-400 mr-1 shrink-0" />
                {PLAYBACK_RATES.map((rate) => (
                  <button
                    key={rate}
                    onClick={() => {
                      setPlaybackRate(rate);
                      playerRef.current?.setPlaybackRate(rate);
                    }}
                    className={`px-2 py-1.5 rounded-md text-xs font-mono transition cursor-pointer ${
                      playbackRate === rate
                        ? 'bg-blue-600 text-white font-semibold'
                        : 'bg-slate-800 text-slate-400 hover:text-white hover:bg-slate-700'
                    }`}
                  >
                    {rate}x
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* LISTE DES SCHÉMAS TACTIQUES ENREGISTRÉS */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <Eye className="w-4 h-4 text-amber-400" />
                <h2 className="text-sm font-semibold text-white">
                  Calques tactiques sur la timeline ({annotations.length})
                </h2>
              </div>
              {annotations.length > 0 && (
                <button
                  onClick={() => setAnnotations([])}
                  className="text-xs text-red-400 hover:text-red-300 transition cursor-pointer"
                >
                  Tout effacer
                </button>
              )}
            </div>

            {annotations.length === 0 ? (
              <p className="text-xs text-slate-500">
                Cliquez sur <span className="text-slate-300 font-medium">« Annoter l’action »</span>{' '}
                pour tracer des flèches, zones ou cercles joueurs synchronisés au timecode.
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {annotations.map((ann, idx) => {
                  const isVisibleNow =
                    currentTime >= ann.startTime && currentTime <= ann.endTime;
                  const typeLabels = {
                    arrow: 'Flèche',
                    freehand: 'Crayon',
                    player: 'Joueur',
                    polygon: 'Zone',
                  };
                  return (
                    <div
                      key={ann.id}
                      className={`flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs transition ${
                        isVisibleNow
                          ? 'bg-amber-500/15 border-amber-400/60 text-white'
                          : 'bg-slate-950 border-slate-800 text-slate-300'
                      }`}
                    >
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: ann.shape.color }}
                      />
                      <button
                        onClick={() => {
                          playerRef.current?.seekTo(ann.startTime, true);
                          playerRef.current?.pauseVideo();
                        }}
                        className="hover:text-amber-300 font-medium cursor-pointer"
                      >
                        #{idx + 1} {typeLabels[ann.shape.type]} •{' '}
                        <span className="font-mono">{formatTime(ann.startTime)}</span>
                      </button>
                      <button
                        onClick={() =>
                          setAnnotations((prev) => prev.filter((item) => item.id !== ann.id))
                        }
                        className="text-slate-500 hover:text-red-400 ml-1 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {/* ==================================================================
            COLONNE DROITE (4 cols) : SÉQUENÇAGE & PLAYLIST ANALYSE
           ================================================================== */}
        <aside className="xl:col-span-4 flex flex-col gap-4">
          {/* FORMULAIRE DE DÉCOUPAGE (TAGGING) */}
          <form
            onSubmit={handleAddSequence}
            className="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex flex-col gap-3 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <Scissors className="w-4 h-4 text-emerald-400" />
                Découper une séquence
              </div>
              <span className="text-[11px] text-slate-500 font-mono">Raccourcis : I / O</span>
            </div>

            {/* Boutons In / Out */}
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setDraftIn(currentTime)}
                className="flex flex-col items-center justify-center bg-slate-950 hover:bg-slate-800/80 border border-slate-700/80 rounded-xl p-2.5 transition cursor-pointer"
              >
                <span className="text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
                  Début (In)
                </span>
                <span className="font-mono text-base font-bold text-emerald-400 mt-0.5">
                  {draftIn !== null ? formatTime(draftIn) : '--:--.-'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setDraftOut(currentTime)}
                className="flex flex-col items-center justify-center bg-slate-950 hover:bg-slate-800/80 border border-slate-700/80 rounded-xl p-2.5 transition cursor-pointer"
              >
                <span className="text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
                  Fin (Out)
                </span>
                <span className="font-mono text-base font-bold text-amber-400 mt-0.5">
                  {draftOut !== null ? formatTime(draftOut) : '--:--.-'}
                </span>
              </button>
            </div>

            <input
              type="text"
              value={seqTitle}
              onChange={(e) => setSeqTitle(e.target.value)}
              placeholder="Nom de l'action (ex: Pressing perte de balle)"
              className="bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-blue-500"
            />

            <div className="flex items-center gap-2">
              <Tag className="w-4 h-4 text-slate-400 shrink-0" />
              <select
                value={seqTag}
                onChange={(e) => setSeqTag(e.target.value)}
                className="flex-1 bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-slate-200 focus:outline-none focus:border-blue-500 cursor-pointer"
              >
                {PRESET_TAGS.map((tag) => (
                  <option key={tag} value={tag}>
                    {tag}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="submit"
              disabled={draftIn === null || draftOut === null || draftOut <= draftIn}
              className="flex items-center justify-center gap-1.5 bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-800 disabled:text-slate-500 text-white font-semibold text-sm py-2.5 rounded-xl transition cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Enregistrer la séquence
            </button>
          </form>

          {/* PLAYLIST DES SÉQUENCES & BOUCLE */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex-1 flex flex-col shadow-xl">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <h2 className="text-sm font-semibold text-white">
                Séquences ({filteredSequences.length})
              </h2>

              <div className="flex items-center gap-1.5">
                {sequences.length > 0 && (
                  <button
                    onClick={() => playSequence(filteredSequences[0] || sequences[0], true)}
                    className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium transition cursor-pointer ${
                      isPlaylistMode
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                    }`}
                    title="Enchaîner toutes les séquences"
                  >
                    <Play className="w-3 h-3" /> Tout lire
                  </button>
                )}

                <button
                  onClick={() => setIsLooping((prev) => !prev)}
                  className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium transition cursor-pointer ${
                    isLooping
                      ? 'bg-blue-600 text-white'
                      : 'bg-slate-800 text-slate-400 hover:text-white'
                  }`}
                  title="Activer/désactiver la lecture en boucle"
                >
                  <Repeat className="w-3 h-3" />
                  Boucle {isLooping ? 'ON' : 'OFF'}
                </button>
              </div>
            </div>

            {/* Filtre par catégorie tactique */}
            {sequences.length > 0 && (
              <div className="mb-3">
                <select
                  value={filterTag}
                  onChange={(e) => setFilterTag(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-300 focus:outline-none focus:border-blue-500 cursor-pointer"
                >
                  <option value="ALL">Tous les thèmes tactiques ({sequences.length})</option>
                  {PRESET_TAGS.map((tag) => (
                    <option key={tag} value={tag}>
                      {tag}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Liste des clips */}
            {filteredSequences.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center py-10 px-4 border border-dashed border-slate-800 rounded-xl">
                <Scissors className="w-7 h-7 text-slate-600 mb-2" />
                <p className="text-xs text-slate-400 font-medium">Aucune séquence dans cette vue</p>
                <p className="text-[11px] text-slate-500 mt-1">
                  Marquez un point Début (In) et Fin (Out) pendant la vidéo pour créer un extrait.
                </p>
              </div>
            ) : (
              <div className="flex flex-col gap-2.5 overflow-y-auto max-h-[460px] pr-1">
                {filteredSequences.map((seq) => {
                  const isActive = seq.id === activeSequenceId;
                  return (
                    <div
                      key={seq.id}
                      onClick={() => playSequence(seq, false)}
                      className={`group p-3 rounded-xl border transition cursor-pointer ${
                        isActive
                          ? 'bg-blue-950/40 border-blue-500 shadow-md shadow-blue-950/30'
                          : 'bg-slate-950 border-slate-800 hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <span className="inline-block text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-md bg-slate-800 text-blue-300 mb-1.5">
                            {seq.tag}
                          </span>
                          <h3 className="text-sm font-semibold text-white truncate flex items-center gap-1">
                            {isActive && (
                              <ChevronRight className="w-4 h-4 text-blue-400 shrink-0" />
                            )}
                            {seq.title}
                          </h3>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              if (isRecording && recordingSeqId === seq.id) {
                                stopVideoCapture();
                              } else {
                                startSequenceVideoCapture(seq);
                              }
                            }}
                            title="Capturer uniquement l’image du lecteur et télécharger en MP4"
                            className={`p-1 rounded transition cursor-pointer ${
                              isRecording && recordingSeqId === seq.id
                                ? 'text-red-400 bg-red-950/60 animate-pulse'
                                : 'text-slate-400 hover:text-emerald-400'
                            }`}
                          >
                            <Video className="w-4 h-4" />
                          </button>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setClipModalSeq(seq);
                            }}
                            title="Extraire et partager le lien de cet extrait YouTube"
                            className="text-slate-400 hover:text-blue-400 p-1 rounded transition cursor-pointer"
                          >
                            <Share2 className="w-4 h-4" />
                          </button>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setSequences((prev) => prev.filter((item) => item.id !== seq.id));
                              if (activeSequenceId === seq.id) {
                                setActiveSequenceId(null);
                                setIsPlaylistMode(false);
                              }
                            }}
                            title="Supprimer la séquence"
                            className="text-slate-600 hover:text-red-400 p-1 rounded transition cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      <div className="flex items-center justify-between mt-2.5 pt-2 border-t border-slate-800/80 text-xs font-mono text-slate-400">
                        <span>
                          {formatTime(seq.startTime)} → {formatTime(seq.endTime)}
                        </span>
                        <span className="text-slate-300 font-semibold">
                          {(seq.endTime - seq.startTime).toFixed(1)}s
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </aside>
      </main>
    </div>
  );
}