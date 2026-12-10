import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AtSign,
  Check,
  CheckCheck,
  Edit3,
  FileText,
  Forward,
  Loader2,
  MessageCircle,
  Mic,
  Paperclip,
  Pause,
  Pin,
  PinOff,
  Play,
  Reply,
  Search,
  Send,
  Smile,
  Square,
  Trash2,
  User,
  Users,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useFamilyData } from '../context/FamilyDataContext';
import { compressFileForCloud } from '../firebase';
import { AVATAR_PRESETS, type FamilyChatMessage, type FamilyMember } from '../types';
import { AttachmentViewerModal, DEFAULT_ATTACHMENT_ACCEPT } from './AttachmentField';

const QUICK_REACTIONS = ['👍', '❤️', '😂', '😮', '😢', '🙏'];
const COMPOSER_EMOJIS = [
  '😊', '😂', '❤️', '👍', '🙏', '🎉', '🔥', '👏',
  '🏠', '🛒', '💸', '🚗', '🍽️', '📅', '✅', '⚠️',
  '💊', '🐾', '📸', '📝', '🥳', '😎', '🤔', '🙌',
];

const SENDER_NAME_COLORS = [
  'text-emerald-600 dark:text-emerald-400',
  'text-indigo-600 dark:text-indigo-400',
  'text-amber-600 dark:text-amber-400',
  'text-rose-600 dark:text-rose-400',
  'text-sky-600 dark:text-sky-400',
  'text-violet-600 dark:text-violet-400',
];

function colorForUid(uid: string): string {
  let hash = 0;
  for (let i = 0; i < uid.length; i += 1) {
    hash = (hash * 31 + uid.charCodeAt(i)) >>> 0;
  }
  return SENDER_NAME_COLORS[hash % SENDER_NAME_COLORS.length];
}

export function buildDmChannelId(uidA: string, uidB: string): string {
  const pair = [uidA, uidB].sort();
  return `dm_${pair[0]}_${pair[1]}`;
}

function formatTimeHHMM(ms: number): string {
  if (!ms) return '';
  const d = new Date(ms);
  return d.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hour12: false });
}

function formatDayLabel(ms: number): string {
  const d = new Date(ms);
  const now = new Date();
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startTarget = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const diffDays = Math.round((startToday - startTarget) / 86400_000);
  if (diffDays === 0) return 'Hoy';
  if (diffDays === 1) return 'Ayer';
  return d.toLocaleDateString('es-AR', { weekday: 'short', day: 'numeric', month: 'short' });
}

function formatSidebarTime(ms: number): string {
  if (!ms) return '';
  const d = new Date(ms);
  const now = new Date();
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startTarget = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const diffDays = Math.round((startToday - startTarget) / 86400_000);
  if (diffDays === 0) return formatTimeHHMM(ms);
  if (diffDays === 1) return 'Ayer';
  return d.toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit' });
}

function formatDurationSec(sec?: number): string {
  const total = Math.max(0, Math.round(sec || 0));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function messagePreviewText(msg?: FamilyChatMessage): string {
  if (!msg) return 'Toca para iniciar conversación';
  if (msg.deleted) return 'Mensaje eliminado';
  if (msg.messageType === 'audio') return `🎤 Nota de voz (${formatDurationSec(msg.audioDurationSec)})`;
  if (msg.messageType === 'image') return msg.text ? `📷 ${msg.text}` : '📷 Foto';
  if (msg.messageType === 'file') return msg.text ? `📎 ${msg.text}` : `📎 ${msg.attachmentName || 'Archivo'}`;
  return msg.text;
}

interface AttachmentCacheHook {
  urls: Record<string, string>;
  loadingIds: Record<string, boolean>;
  loadAttachment: (attachmentId: string) => Promise<string | null>;
}

function useAttachmentCache(): AttachmentCacheHook {
  const { getCloudAttachmentUrl } = useFamilyData();
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [loadingIds, setLoadingIds] = useState<Record<string, boolean>>({});
  const inflightRef = useRef<Record<string, Promise<string | null>>>({});

  const loadAttachment = async (attachmentId: string): Promise<string | null> => {
    if (!attachmentId) return null;
    if (urls[attachmentId]) return urls[attachmentId];
    if (attachmentId in inflightRef.current) {
      return inflightRef.current[attachmentId];
    }
    setLoadingIds((prev) => ({ ...prev, [attachmentId]: true }));
    const req = getCloudAttachmentUrl(attachmentId)
      .then((res) => {
        if (res) {
          setUrls((prev) => ({ ...prev, [attachmentId]: res }));
        }
        return res;
      })
      .finally(() => {
        delete inflightRef.current[attachmentId];
        setLoadingIds((prev) => ({ ...prev, [attachmentId]: false }));
      });
    inflightRef.current[attachmentId] = req;
    return req;
  };

  return { urls, loadingIds, loadAttachment };
}

interface VoiceNotePlayerProps {
  attachmentId?: string;
  durationSec?: number;
  isOwn: boolean;
  cache: AttachmentCacheHook;
}

const VoiceNotePlayer: React.FC<VoiceNotePlayerProps> = ({
  attachmentId,
  durationSec,
  isOwn,
  cache,
}) => {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(durationSec || 0);
  const [error, setError] = useState(false);

  const audioUrl = attachmentId ? cache.urls[attachmentId] : undefined;
  const isLoading = attachmentId ? Boolean(cache.loadingIds[attachmentId]) : false;

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
      }
    };
  }, []);

  const togglePlay = async () => {
    if (!attachmentId) return;
    let url = audioUrl;
    if (!url) {
      url = (await cache.loadAttachment(attachmentId)) || undefined;
    }
    if (!url) {
      setError(true);
      return;
    }

    if (!audioRef.current) {
      const audio = new Audio(url);
      audioRef.current = audio;
      audio.onloadedmetadata = () => {
        if (Number.isFinite(audio.duration) && audio.duration > 0) {
          setDuration(audio.duration);
        }
      };
      audio.ontimeupdate = () => {
        const d = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : duration || 1;
        setCurrentTime(audio.currentTime);
        setProgress(Math.min(100, (audio.currentTime / d) * 100));
      };
      audio.onended = () => {
        setPlaying(false);
        setProgress(0);
        setCurrentTime(0);
      };
      audio.onerror = () => {
        setPlaying(false);
        setError(true);
      };
    }

    if (playing) {
      audioRef.current.pause();
      setPlaying(false);
    } else {
      try {
        await audioRef.current.play();
        setPlaying(true);
      } catch {
        setError(true);
      }
    }
  };

  return (
    <div className="flex items-center gap-2.5 min-w-[195px] sm:min-w-[225px] py-0.5">
      <button
        type="button"
        onClick={togglePlay}
        disabled={isLoading}
        className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition-colors ${
          isOwn
            ? 'bg-white/20 hover:bg-white/30 text-white'
            : 'accent-bg text-white hover:opacity-90'
        }`}
        aria-label={playing ? 'Pausar audio' : 'Reproducir audio'}
      >
        {isLoading ? (
          <Loader2 className="w-4 h-4 animate-spin" />
        ) : playing ? (
          <Pause className="w-4 h-4" />
        ) : (
          <Play className="w-4 h-4 ml-0.5" />
        )}
      </button>

      <div className="flex-1 min-w-0 space-y-1">
        <div
          className={`h-1.5 rounded-full overflow-hidden ${
            isOwn ? 'bg-white/25' : 'bg-slate-200 dark:bg-slate-700'
          }`}
        >
          <div
            className={`h-full rounded-full transition-all ${
              isOwn ? 'bg-white' : 'accent-bg'
            }`}
            style={{ width: `${progress}%` }}
          />
        </div>
        <div className="flex items-center justify-between text-[10px] tabular-nums opacity-85">
          <span>{error ? 'No disponible' : playing ? formatDurationSec(currentTime) : 'Nota de voz'}</span>
          <span>{formatDurationSec(duration)}</span>
        </div>
      </div>
    </div>
  );
};

interface ChatChannelItem {
  channelId: string;
  kind: 'family' | 'dm' | 'self';
  title: string;
  subtitle: string;
  avatarUrl?: string;
  peerMember?: FamilyMember;
  participants: string[];
  pushTargetUid: string;
  lastMessage?: FamilyChatMessage;
  unreadCount: number;
}

export const FamilyChatModule: React.FC = () => {
  const { authUser, activeFamily, currentMember, members, canWrite } = useApp();
  const {
    chatMessages,
    sendChatMessage,
    toggleChatReaction,
    editChatMessage,
    deleteChatMessage,
    togglePinChatMessage,
    markChannelMessagesRead,
    uploadCloudAttachment,
  } = useFamilyData();

  const uid = authUser?.uid || '';
  const writable = canWrite('chat');
  const activeMembers = useMemo(
    () => members.filter((m) => m.status === 'active'),
    [members]
  );

  const [selectedChannelId, setSelectedChannelId] = useState<string>('family');
  const [mobileShowThread, setMobileShowThread] = useState(false);
  const [sidebarSearch, setSidebarSearch] = useState('');
  const [inChatSearchOpen, setInChatSearchOpen] = useState(false);
  const [inChatSearch, setInChatSearch] = useState('');
  const [filterKind, setFilterKind] = useState<'all' | 'pinned' | 'image' | 'audio' | 'file'>('all');

  const [composerText, setComposerText] = useState('');
  const [replyTarget, setReplyTarget] = useState<FamilyChatMessage | null>(null);
  const [editingTarget, setEditingTarget] = useState<FamilyChatMessage | null>(null);
  const [forwardTargetMsg, setForwardTargetMsg] = useState<FamilyChatMessage | null>(null);
  const [emojiMenuOpen, setEmojiMenuOpen] = useState(false);
  const [mentionMenuOpen, setMentionMenuOpen] = useState(false);
  const [activeMsgActionsId, setActiveMsgActionsId] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);

  // Staged attachment before sending
  const [stagedAttachment, setStagedAttachment] = useState<{
    fileName: string;
    mimeType: string;
    dataUrl: string;
    isImage: boolean;
  } | null>(null);
  const [preparingFile, setPreparingFile] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Voice note recorder
  const [recording, setRecording] = useState(false);
  const [recordingSec, setRecordingSec] = useState(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const recordStreamRef = useRef<MediaStream | null>(null);
  const recordStartMsRef = useRef<number>(0);

  // Attachment preview cache & modal
  const attachmentCache = useAttachmentCache();
  const [viewerModal, setViewerModal] = useState<{ url: string; title: string; fileName?: string } | null>(null);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const messageRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const inputRef = useRef<HTMLTextAreaElement | null>(null);

  // Build list of channels (Group + Member DMs + Personal Notes)
  const channels = useMemo<ChatChannelItem[]>(() => {
    const byChannel = new Map<string, FamilyChatMessage[]>();
    for (const msg of chatMessages) {
      const list = byChannel.get(msg.channelId) || [];
      list.push(msg);
      byChannel.set(msg.channelId, list);
    }

    const items: ChatChannelItem[] = [];
    const groupMsgs = byChannel.get('family') || [];
    const groupUnread = groupMsgs.filter((m) => m.senderUid !== uid && !m.readBy?.includes(uid)).length;
    items.push({
      channelId: 'family',
      kind: 'family',
      title: activeFamily?.name ? `Grupo · ${activeFamily.name}` : 'Grupo Familiar',
      subtitle: `${activeMembers.length} ${activeMembers.length === 1 ? 'integrante' : 'integrantes'}`,
      participants: ['family'],
      pushTargetUid: 'all',
      lastMessage: groupMsgs[groupMsgs.length - 1],
      unreadCount: groupUnread,
    });

    const otherMembers = activeMembers.filter((m) => m.uid !== uid);
    for (const m of otherMembers) {
      const chId = buildDmChannelId(uid, m.uid);
      const msgs = byChannel.get(chId) || [];
      const unread = msgs.filter((msg) => msg.senderUid !== uid && !msg.readBy?.includes(uid)).length;
      items.push({
        channelId: chId,
        kind: 'dm',
        title: m.displayName,
        subtitle: m.customRoleName || (m.role === 'primary_admin' || m.role === 'secondary_admin' ? 'Administrador' : m.role === 'child' ? 'Hijo / Hija' : 'Integrante'),
        avatarUrl: m.photoURL || AVATAR_PRESETS[0],
        peerMember: m,
        participants: [uid, m.uid].sort(),
        pushTargetUid: m.uid,
        lastMessage: msgs[msgs.length - 1],
        unreadCount: unread,
      });
    }

    if (uid) {
      const selfChId = buildDmChannelId(uid, uid);
      const selfMsgs = byChannel.get(selfChId) || [];
      items.push({
        channelId: selfChId,
        kind: 'self',
        title: `${currentMember?.displayName || 'Tú'} (Notas personales)`,
        subtitle: 'Mensajes privados guardados para ti',
        avatarUrl: currentMember?.photoURL || AVATAR_PRESETS[0],
        participants: [uid, uid],
        pushTargetUid: uid,
        lastMessage: selfMsgs[selfMsgs.length - 1],
        unreadCount: 0,
      });
    }

    return items.sort((a, b) => {
      if (a.channelId === 'family') return -1;
      if (b.channelId === 'family') return 1;
      const aTime = a.lastMessage?.createdAtMs || 0;
      const bTime = b.lastMessage?.createdAtMs || 0;
      if (aTime !== bTime) return bTime - aTime;
      return a.kind === 'self' ? 1 : b.kind === 'self' ? -1 : a.title.localeCompare(b.title);
    });
  }, [chatMessages, activeFamily?.name, activeMembers, uid, currentMember]);

  const filteredChannels = useMemo(() => {
    const q = sidebarSearch.trim().toLowerCase();
    if (!q) return channels;
    return channels.filter(
      (c) =>
        c.title.toLowerCase().includes(q) ||
        messagePreviewText(c.lastMessage).toLowerCase().includes(q)
    );
  }, [channels, sidebarSearch]);

  const activeChannel =
    channels.find((c) => c.channelId === selectedChannelId) || channels[0];

  const channelMessages = useMemo(
    () => chatMessages.filter((m) => m.channelId === activeChannel?.channelId),
    [chatMessages, activeChannel?.channelId]
  );

  const visibleMessages = useMemo(() => {
    const q = inChatSearch.trim().toLowerCase();
    return channelMessages.filter((m) => {
      if (filterKind !== 'all') {
        if (m.deleted) return false;
        if (filterKind === 'pinned' && !m.pinned) return false;
        if (filterKind !== 'pinned' && m.messageType !== filterKind) return false;
      }
      if (!q) return true;
      return !m.deleted && `${m.text} ${m.senderName} ${m.attachmentName || ''}`.toLowerCase().includes(q);
    });
  }, [channelMessages, inChatSearch, filterKind]);

  const pinnedMessages = useMemo(
    () => channelMessages.filter((m) => m.pinned && !m.deleted),
    [channelMessages]
  );

  // Lazy-load image attachment previews in view
  useEffect(() => {
    const imgMsgs = visibleMessages.filter(
      (m) => !m.deleted && m.messageType === 'image' && m.attachmentId && !attachmentCache.urls[m.attachmentId]
    );
    imgMsgs.slice(-16).forEach((m) => {
      if (m.attachmentId) {
        void attachmentCache.loadAttachment(m.attachmentId);
      }
    });
  }, [visibleMessages]);

  // Mark active channel messages as read when opened/updated
  useEffect(() => {
    if (!activeChannel) return;
    const hasUnread = channelMessages.some(
      (m) => m.senderUid !== uid && !m.readBy?.includes(uid)
    );
    if (hasUnread) {
      const t = setTimeout(() => {
        void markChannelMessagesRead(activeChannel.channelId);
      }, 350);
      return () => clearTimeout(t);
    }
  }, [activeChannel?.channelId, channelMessages.length, uid]);

  // Auto-scroll to bottom on new message in active thread
  useEffect(() => {
    if (!inChatSearch.trim()) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [activeChannel?.channelId, channelMessages.length]);

  useEffect(() => {
    return () => {
      if (recordTimerRef.current) clearInterval(recordTimerRef.current);
      if (recordStreamRef.current) {
        recordStreamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  const scrollToMessage = (msgId: string) => {
    const el = messageRefs.current[msgId];
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el.classList.add('ring-2', 'ring-emerald-400');
      setTimeout(() => {
        el.classList.remove('ring-2', 'ring-emerald-400');
      }, 1500);
    }
  };

  const handleSelectChannel = (chId: string) => {
    setSelectedChannelId(chId);
    setMobileShowThread(true);
    setReplyTarget(null);
    setEditingTarget(null);
    setForwardTargetMsg(null);
    setFilterKind('all');
    setActiveMsgActionsId(null);
    setChatError(null);
  };

  const handleForwardMessage = async (msg: FamilyChatMessage, destChannel: ChatChannelItem) => {
    if (!writable || sending) return;
    setSending(true);
    setChatError(null);
    try {
      await sendChatMessage({
        channelId: destChannel.channelId,
        participants: destChannel.participants,
        messageType: msg.messageType,
        text: msg.text ? (msg.messageType === 'text' ? `↪ Reenviado (${msg.senderName}): ${msg.text}` : msg.text) : '',
        attachmentId: msg.attachmentId,
        attachmentName: msg.attachmentName,
        attachmentMimeType: msg.attachmentMimeType,
        audioDurationSec: msg.audioDurationSec,
        pushTargetUid: destChannel.pushTargetUid,
      });
      setForwardTargetMsg(null);
      setActiveMsgActionsId(null);
      handleSelectChannel(destChannel.channelId);
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'No se pudo reenviar el mensaje.');
    } finally {
      setSending(false);
    }
  };

  const handleFilePicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPreparingFile(true);
    setChatError(null);
    try {
      const comp = await compressFileForCloud(file, 1200);
      setStagedAttachment({
        fileName: file.name,
        mimeType: comp.mimeType,
        dataUrl: comp.dataUrl,
        isImage: comp.mimeType.startsWith('image/'),
      });
      inputRef.current?.focus();
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'No se pudo preparar el archivo.');
    } finally {
      setPreparingFile(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSend = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!activeChannel || !writable || sending) return;

    if (editingTarget) {
      const trimmed = composerText.trim();
      if (!trimmed) return;
      setSending(true);
      setChatError(null);
      try {
        await editChatMessage(editingTarget.id, trimmed);
        setEditingTarget(null);
        setComposerText('');
      } catch (err) {
        setChatError(err instanceof Error ? err.message : 'No se pudo editar el mensaje.');
      } finally {
        setSending(false);
      }
      return;
    }

    const trimmed = composerText.trim();
    if (!trimmed && !stagedAttachment) return;

    setSending(true);
    setChatError(null);
    setEmojiMenuOpen(false);
    try {
      let attachmentId: string | undefined;
      let attachmentName: string | undefined;
      let attachmentMimeType: string | undefined;
      let messageType: 'text' | 'image' | 'file' = 'text';

      if (stagedAttachment) {
        attachmentId = await uploadCloudAttachment(
          stagedAttachment.fileName,
          stagedAttachment.mimeType,
          stagedAttachment.dataUrl
        );
        attachmentName = stagedAttachment.fileName;
        attachmentMimeType = stagedAttachment.mimeType;
        messageType = stagedAttachment.isImage ? 'image' : 'file';
      }

      await sendChatMessage({
        channelId: activeChannel.channelId,
        participants: activeChannel.participants,
        messageType,
        text: trimmed,
        attachmentId,
        attachmentName,
        attachmentMimeType,
        replyTo: replyTarget
          ? {
              id: replyTarget.id,
              senderName: replyTarget.senderName,
              snippet: messagePreviewText(replyTarget),
            }
          : undefined,
        pushTargetUid: activeChannel.pushTargetUid,
      });

      setComposerText('');
      setStagedAttachment(null);
      setReplyTarget(null);
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'No se pudo enviar el mensaje.');
    } finally {
      setSending(false);
    }
  };

  const stopRecordingCleanup = () => {
    if (recordTimerRef.current) {
      clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    if (recordStreamRef.current) {
      recordStreamRef.current.getTracks().forEach((t) => t.stop());
      recordStreamRef.current = null;
    }
    setRecording(false);
    setRecordingSec(0);
  };

  const startVoiceRecording = async () => {
    if (!writable || recording || sending) return;
    setChatError(null);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setChatError('Tu navegador no admite grabación de notas de voz.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      recordStreamRef.current = stream;

      const mimeOptions = [
        'audio/webm;codecs=opus',
        'audio/webm',
        'audio/mp4',
        'audio/ogg;codecs=opus',
      ];
      const chosenMime = mimeOptions.find((m) => MediaRecorder.isTypeSupported(m));
      const recorder = chosenMime
        ? new MediaRecorder(stream, { mimeType: chosenMime, audioBitsPerSecond: 16000 })
        : new MediaRecorder(stream, { audioBitsPerSecond: 16000 });

      audioChunksRef.current = [];
      mediaRecorderRef.current = recorder;
      recordStartMsRef.current = Date.now();
      setRecording(true);
      setRecordingSec(0);

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          audioChunksRef.current.push(ev.data);
        }
      };

      recordTimerRef.current = setInterval(() => {
        const secs = Math.floor((Date.now() - recordStartMsRef.current) / 1000);
        setRecordingSec(secs);
        if (secs >= 90) {
          void finishAndSendVoiceRecording();
        }
      }, 400);

      recorder.start(250);
    } catch {
      setChatError('Permiso de micrófono denegado o no disponible.');
      stopRecordingCleanup();
    }
  };

  const cancelVoiceRecording = () => {
    const rec = mediaRecorderRef.current;
    if (rec && rec.state !== 'inactive') {
      rec.onstop = null;
      rec.stop();
    }
    audioChunksRef.current = [];
    stopRecordingCleanup();
  };

  const finishAndSendVoiceRecording = async () => {
    const rec = mediaRecorderRef.current;
    if (!rec || !activeChannel) {
      stopRecordingCleanup();
      return;
    }
    const elapsedSec = Math.max(1, Math.round((Date.now() - recordStartMsRef.current) / 1000));

    await new Promise<void>((resolve) => {
      rec.onstop = () => resolve();
      if (rec.state !== 'inactive') {
        rec.stop();
      } else {
        resolve();
      }
    });

    const blobType = rec.mimeType || 'audio/webm';
    const blob = new Blob(audioChunksRef.current, { type: blobType });
    audioChunksRef.current = [];
    stopRecordingCleanup();

    if (blob.size < 300) return;

    setSending(true);
    setChatError(null);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('No se pudo leer el audio grabado.'));
        reader.readAsDataURL(blob);
      });

      if (dataUrl.length > 445000) {
        throw new Error('La nota de voz es demasiado larga para enviarla en la nube (máx. ~90 s).');
      }

      const ext = blobType.includes('mp4') ? 'm4a' : blobType.includes('ogg') ? 'ogg' : 'webm';
      const fileName = `nota-voz-${Date.now()}.${ext}`;
      const attachmentId = await uploadCloudAttachment(fileName, blobType.split(';')[0] || 'audio/webm', dataUrl);

      await sendChatMessage({
        channelId: activeChannel.channelId,
        participants: activeChannel.participants,
        messageType: 'audio',
        text: '',
        attachmentId,
        attachmentName: fileName,
        attachmentMimeType: blobType.split(';')[0] || 'audio/webm',
        audioDurationSec: elapsedSec,
        replyTo: replyTarget
          ? {
              id: replyTarget.id,
              senderName: replyTarget.senderName,
              snippet: messagePreviewText(replyTarget),
            }
          : undefined,
        pushTargetUid: activeChannel.pushTargetUid,
      });
      setReplyTarget(null);
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'No se pudo enviar la nota de voz.');
    } finally {
      setSending(false);
    }
  };

  const openAttachmentViewer = async (msg: FamilyChatMessage) => {
    if (!msg.attachmentId) return;
    const url = await attachmentCache.loadAttachment(msg.attachmentId);
    if (url) {
      setViewerModal({
        url,
        title: msg.attachmentName || 'Archivo compartido',
        fileName: msg.attachmentName,
      });
    } else {
      setChatError('El archivo ya no está disponible.');
    }
  };

  // Group messages with date labels
  const renderedRows = useMemo(() => {
    const out: Array<{ type: 'day'; label: string; key: string } | { type: 'msg'; msg: FamilyChatMessage; key: string }> = [];
    let prevDay = '';
    for (const m of visibleMessages) {
      const dayLabel = formatDayLabel(m.createdAtMs);
      if (dayLabel !== prevDay) {
        prevDay = dayLabel;
        out.push({ type: 'day', label: dayLabel, key: `day_${m.id}_${dayLabel}` });
      }
      out.push({ type: 'msg', msg: m, key: m.id });
    }
    return out;
  }, [visibleMessages]);

  return (
    <div className="h-[calc(100dvh-8.5rem)] lg:h-[calc(100dvh-6.2rem)] min-h-[460px] rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm overflow-hidden flex">
      {/* Left Sidebar: Conversations */}
      <aside
        className={`w-full md:w-80 lg:w-[330px] border-r border-slate-200 dark:border-slate-800 flex flex-col shrink-0 bg-white dark:bg-slate-900 ${
          mobileShowThread ? 'hidden md:flex' : 'flex'
        }`}
      >
        <div className="p-3.5 border-b border-slate-100 dark:border-slate-800 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl accent-bg text-white flex items-center justify-center shrink-0">
                <MessageCircle className="w-4 h-4" />
              </div>
              <div>
                <h1 className="text-sm font-bold text-slate-900 dark:text-white leading-tight">
                  Mensajes Familiares
                </h1>
                <p className="text-[11px] text-slate-500">
                  Grupo y chats privados en tiempo real
                </p>
              </div>
            </div>
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={sidebarSearch}
              onChange={(e) => setSidebarSearch(e.target.value)}
              placeholder="Buscar chat o mensaje..."
              className="w-full min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-8 pr-8 text-xs"
            />
            {sidebarSearch && (
              <button
                type="button"
                onClick={() => setSidebarSearch('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                aria-label="Limpiar búsqueda"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/70">
          {filteredChannels.map((ch) => {
            const isSelected = activeChannel?.channelId === ch.channelId;
            return (
              <button
                key={ch.channelId}
                type="button"
                onClick={() => handleSelectChannel(ch.channelId)}
                className={`w-full px-3.5 py-3 flex items-center gap-3 text-left transition-colors ${
                  isSelected
                    ? 'bg-emerald-50/90 dark:bg-emerald-950/35'
                    : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                }`}
              >
                {ch.kind === 'family' ? (
                  <div className="w-11 h-11 rounded-full accent-bg text-white flex items-center justify-center shrink-0">
                    <Users className="w-5 h-5" />
                  </div>
                ) : ch.avatarUrl ? (
                  <img
                    src={ch.avatarUrl}
                    alt={ch.title}
                    className="w-11 h-11 rounded-full object-cover shrink-0 border border-slate-200 dark:border-slate-700"
                  />
                ) : (
                  <div className="w-11 h-11 rounded-full bg-slate-200 dark:bg-slate-700 flex items-center justify-center shrink-0">
                    <User className="w-5 h-5 text-slate-500" />
                  </div>
                )}

                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                      {ch.title}
                    </p>
                    <span className="text-[10px] text-slate-400 tabular-nums shrink-0">
                      {ch.lastMessage ? formatSidebarTime(ch.lastMessage.createdAtMs) : ''}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 mt-0.5">
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {ch.lastMessage
                        ? `${ch.kind === 'family' && ch.lastMessage.senderUid !== uid ? `${ch.lastMessage.senderName.split(' ')[0]}: ` : ''}${messagePreviewText(ch.lastMessage)}`
                        : ch.subtitle}
                    </p>
                    {ch.unreadCount > 0 && (
                      <span className="min-w-[18px] h-[18px] px-1 rounded-full accent-bg text-white text-[10px] font-bold tabular-nums flex items-center justify-center shrink-0">
                        {ch.unreadCount}
                      </span>
                    )}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </aside>

      {/* Right Main Chat Area */}
      <section
        className={`flex-1 flex flex-col min-w-0 bg-slate-50/70 dark:bg-slate-950 ${
          mobileShowThread ? 'flex' : 'hidden md:flex'
        }`}
      >
        {activeChannel && (
          <>
            {/* Thread Header */}
            <header className="h-14 sm:h-16 px-3 sm:px-4 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <button
                  type="button"
                  onClick={() => setMobileShowThread(false)}
                  className="md:hidden min-w-[36px] min-h-[36px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                  aria-label="Volver a conversaciones"
                >
                  <X className="w-4 h-4" />
                </button>
                {activeChannel.kind === 'family' ? (
                  <div className="w-9 h-9 rounded-full accent-bg text-white flex items-center justify-center shrink-0">
                    <Users className="w-4 h-4" />
                  </div>
                ) : (
                  <img
                    src={activeChannel.avatarUrl || AVATAR_PRESETS[0]}
                    alt={activeChannel.title}
                    className="w-9 h-9 rounded-full object-cover shrink-0 border border-slate-200 dark:border-slate-700"
                  />
                )}
                <div className="min-w-0">
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                    {activeChannel.title}
                  </h2>
                  <p className="text-[11px] text-slate-500 truncate">{activeChannel.subtitle}</p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setInChatSearchOpen((prev) => !prev);
                    setInChatSearch('');
                  }}
                  className={`min-w-[36px] min-h-[36px] px-2.5 rounded-xl border text-xs flex items-center gap-1.5 transition-colors ${
                    inChatSearchOpen
                      ? 'accent-bg text-white border-transparent'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                  title="Buscar dentro de este chat"
                >
                  <Search className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Buscar</span>
                </button>
              </div>
            </header>

            {/* In-chat Search & Type Filter Bar */}
            {inChatSearchOpen && (
              <div className="px-4 py-2 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 space-y-2 shrink-0">
                <div className="flex items-center gap-2">
                  <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <input
                    type="text"
                    autoFocus
                    value={inChatSearch}
                    onChange={(e) => setInChatSearch(e.target.value)}
                    placeholder="Filtrar mensajes en esta conversación..."
                    className="flex-1 bg-transparent text-xs outline-none"
                  />
                  {(inChatSearch || filterKind !== 'all') && (
                    <span className="text-[11px] text-slate-400 tabular-nums">
                      {visibleMessages.length} {visibleMessages.length === 1 ? 'resultado' : 'resultados'}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setInChatSearch('');
                      setFilterKind('all');
                      setInChatSearchOpen(false);
                    }}
                    className="p-1 text-slate-400 hover:text-slate-600"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {([
                    { id: 'all', label: 'Todos' },
                    { id: 'pinned', label: 'Fijados' },
                    { id: 'image', label: 'Fotos' },
                    { id: 'audio', label: 'Audios' },
                    { id: 'file', label: 'Archivos' },
                  ] as const).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setFilterKind(tab.id)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors ${
                        filterKind === tab.id
                          ? 'accent-bg text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Pinned Message Banner */}
            {pinnedMessages.length > 0 && (
              <div className="px-3.5 py-2 bg-amber-50/90 dark:bg-amber-950/30 border-b border-amber-200/70 dark:border-amber-900/50 flex items-center justify-between gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => scrollToMessage(pinnedMessages[pinnedMessages.length - 1].id)}
                  className="flex items-center gap-2 min-w-0 text-left flex-1"
                >
                  <Pin className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold text-amber-800 dark:text-amber-300 truncate">
                      Mensaje fijado · {pinnedMessages[pinnedMessages.length - 1].senderName}
                    </p>
                    <p className="text-[11px] text-amber-700/90 dark:text-amber-200/80 truncate">
                      {messagePreviewText(pinnedMessages[pinnedMessages.length - 1])}
                    </p>
                  </div>
                </button>
                {writable && (
                  <button
                    type="button"
                    onClick={() => void togglePinChatMessage(pinnedMessages[pinnedMessages.length - 1].id)}
                    className="p-1.5 rounded-lg text-amber-700 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/40 shrink-0"
                    title="Desfijar mensaje"
                  >
                    <PinOff className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            )}

            {/* Messages Scroll Feed */}
            <div
              className="flex-1 overflow-y-auto px-3 sm:px-5 py-4 space-y-2.5"
              onClick={() => {
                if (activeMsgActionsId) setActiveMsgActionsId(null);
              }}
            >
              {renderedRows.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center px-6 py-10 space-y-2">
                  <div className="w-12 h-12 rounded-2xl bg-slate-200/70 dark:bg-slate-800 flex items-center justify-center text-slate-400">
                    <MessageCircle className="w-6 h-6" />
                  </div>
                  <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                    {inChatSearch ? 'Sin coincidencias en este chat' : 'Aún no hay mensajes aquí'}
                  </p>
                  <p className="text-xs text-slate-500 max-w-xs">
                    Envía un texto, foto, documento o nota de voz. Toda la familia lo recibirá al instante.
                  </p>
                </div>
              ) : (
                renderedRows.map((row) => {
                  if (row.type === 'day') {
                    return (
                      <div key={row.key} className="flex justify-center py-1.5">
                        <span className="px-3 py-0.5 rounded-full bg-white/90 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 text-[11px] font-medium text-slate-500 dark:text-slate-400 shadow-xs">
                          {row.label}
                        </span>
                      </div>
                    );
                  }

                  const msg = row.msg;
                  const isOwn = msg.senderUid === uid;
                  const reactionEntries = Object.entries(msg.reactions || {}).filter(
                    ([, users]) => Array.isArray(users) && users.length > 0
                  );
                  const readByOthers = (msg.readBy || []).filter((id) => id !== msg.senderUid);
                  const isRead =
                    activeChannel.kind === 'dm' && activeChannel.peerMember
                      ? msg.readBy?.includes(activeChannel.peerMember.uid)
                      : readByOthers.length > 0;
                  const actionsOpen = activeMsgActionsId === msg.id;
                  const cachedImgUrl = msg.attachmentId ? attachmentCache.urls[msg.attachmentId] : undefined;

                  return (
                    <div
                      key={row.key}
                      ref={(el) => {
                        messageRefs.current[msg.id] = el;
                      }}
                      className={`group flex flex-col ${isOwn ? 'items-end' : 'items-start'} transition-shadow rounded-xl`}
                    >
                      <div
                        className={`relative max-w-[85%] sm:max-w-[72%] flex items-end gap-2 ${
                          isOwn ? 'flex-row-reverse' : 'flex-row'
                        }`}
                      >
                        {!isOwn && activeChannel.kind === 'family' && (
                          <img
                            src={msg.senderPhotoUrl || AVATAR_PRESETS[0]}
                            alt={msg.senderName}
                            className="w-7 h-7 rounded-full object-cover shrink-0 mb-0.5 border border-slate-200 dark:border-slate-700"
                          />
                        )}

                        <div
                          onClick={(e) => {
                            e.stopPropagation();
                            if (!msg.deleted) {
                              setActiveMsgActionsId((prev) => (prev === msg.id ? null : msg.id));
                            }
                          }}
                          className={`rounded-2xl px-3.5 py-2 shadow-xs cursor-pointer transition-colors ${
                            msg.deleted
                              ? 'bg-slate-200/70 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 italic'
                              : isOwn
                              ? 'bg-emerald-600 dark:bg-emerald-700 text-white rounded-br-sm'
                              : 'bg-white dark:bg-slate-800 border border-slate-200/90 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-bl-sm'
                          }`}
                        >
                          {/* Sender Name in Group */}
                          {!isOwn && activeChannel.kind === 'family' && !msg.deleted && (
                            <p className={`text-[11px] font-bold mb-0.5 ${colorForUid(msg.senderUid)}`}>
                              {msg.senderName}
                            </p>
                          )}

                          {/* Quoted Reply Box */}
                          {msg.replyToId && !msg.deleted && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                scrollToMessage(msg.replyToId!);
                              }}
                              className={`w-full text-left mb-1.5 px-2.5 py-1.5 rounded-lg border-l-2 text-[11px] block ${
                                isOwn
                                  ? 'bg-black/15 border-white/70 text-white/95'
                                  : 'bg-slate-100 dark:bg-slate-900/70 border-emerald-500 text-slate-600 dark:text-slate-300'
                              }`}
                            >
                              <p className="font-semibold truncate">{msg.replyToSenderName}</p>
                              <p className="truncate opacity-85">{msg.replyToSnippet}</p>
                            </button>
                          )}

                          {/* Message Body */}
                          {msg.deleted ? (
                            <p className="text-xs">Este mensaje fue eliminado</p>
                          ) : (
                            <div className="space-y-1.5">
                              {msg.messageType === 'image' && msg.attachmentId && (
                                <div
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    void openAttachmentViewer(msg);
                                  }}
                                  className="rounded-xl overflow-hidden bg-black/10 cursor-pointer"
                                >
                                  {cachedImgUrl ? (
                                    <img
                                      src={cachedImgUrl}
                                      alt={msg.attachmentName || 'Imagen'}
                                      className="max-w-[260px] max-h-[260px] w-full object-cover rounded-xl"
                                    />
                                  ) : (
                                    <div className="w-48 h-32 flex items-center justify-center gap-2 text-xs opacity-80">
                                      <Loader2 className="w-4 h-4 animate-spin" />
                                      <span>Cargando imagen...</span>
                                    </div>
                                  )}
                                </div>
                              )}

                              {msg.messageType === 'file' && msg.attachmentId && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    void openAttachmentViewer(msg);
                                  }}
                                  className={`flex items-center gap-2.5 px-3 py-2 rounded-xl text-left w-full ${
                                    isOwn
                                      ? 'bg-black/15 hover:bg-black/25 text-white'
                                      : 'bg-slate-100 dark:bg-slate-900 hover:bg-slate-200/70 dark:hover:bg-slate-950 text-slate-800 dark:text-slate-200'
                                  }`}
                                >
                                  <FileText className="w-5 h-5 shrink-0" />
                                  <div className="min-w-0 flex-1">
                                    <p className="text-xs font-semibold truncate">
                                      {msg.attachmentName || 'Documento adjunto'}
                                    </p>
                                    <p className="text-[10px] opacity-80">Toca para ver o descargar</p>
                                  </div>
                                </button>
                              )}

                              {msg.messageType === 'audio' && (
                                <VoiceNotePlayer
                                  attachmentId={msg.attachmentId}
                                  durationSec={msg.audioDurationSec}
                                  isOwn={isOwn}
                                  cache={attachmentCache}
                                />
                              )}

                              {msg.text && (
                                <p className="text-[13px] leading-relaxed whitespace-pre-wrap break-words">
                                  {msg.text}
                                </p>
                              )}
                            </div>
                          )}

                          {/* Footer: Pin + Edited + Timestamp + Read Checks */}
                          <div
                            className={`mt-1 flex items-center justify-end gap-1 text-[10px] tabular-nums ${
                              msg.deleted
                                ? 'opacity-70'
                                : isOwn
                                ? 'text-white/80'
                                : 'text-slate-400 dark:text-slate-400'
                            }`}
                          >
                            {msg.pinned && !msg.deleted && <Pin className="w-2.5 h-2.5" />}
                            {msg.editedAtMs && !msg.deleted && <span>editado</span>}
                            <span>{formatTimeHHMM(msg.createdAtMs)}</span>
                            {isOwn && !msg.deleted && (
                              <span
                                title={
                                  readByOthers.length > 0
                                    ? `Leído por ${readByOthers.length} integrante(s)`
                                    : 'Enviado'
                                }
                              >
                                {isRead ? (
                                  <CheckCheck className="w-3.5 h-3.5 text-sky-200" />
                                ) : (
                                  <Check className="w-3.5 h-3.5 opacity-80" />
                                )}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Reactions Chips */}
                      {reactionEntries.length > 0 && !msg.deleted && (
                        <div className={`flex flex-wrap gap-1 mt-1 ${!isOwn && activeChannel.kind === 'family' ? 'ml-9' : ''}`}>
                          {reactionEntries.map(([emoji, users]) => {
                            const reacted = users.includes(uid);
                            return (
                              <button
                                key={emoji}
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  void toggleChatReaction(msg.id, emoji);
                                }}
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] border transition-colors ${
                                  reacted
                                    ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-400 text-emerald-700 dark:text-emerald-300'
                                    : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                                }`}
                              >
                                <span>{emoji}</span>
                                <span className="tabular-nums font-medium">{users.length}</span>
                              </button>
                            );
                          })}
                        </div>
                      )}

                      {/* Message Action Bar (tap bubble to toggle) */}
                      {actionsOpen && !msg.deleted && (
                        <div
                          onClick={(e) => e.stopPropagation()}
                          className={`mt-1.5 p-1.5 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-lg flex flex-wrap items-center gap-1 z-10 ${
                            !isOwn && activeChannel.kind === 'family' ? 'ml-9' : ''
                          }`}
                        >
                          {QUICK_REACTIONS.map((emoji) => (
                            <button
                              key={emoji}
                              type="button"
                              onClick={() => {
                                void toggleChatReaction(msg.id, emoji);
                                setActiveMsgActionsId(null);
                              }}
                              className="w-7 h-7 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 text-sm flex items-center justify-center"
                            >
                              {emoji}
                            </button>
                          ))}
                          <div className="w-px h-5 bg-slate-200 dark:bg-slate-700 mx-0.5" />
                          {writable && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingTarget(null);
                                setReplyTarget(msg);
                                setActiveMsgActionsId(null);
                                inputRef.current?.focus();
                              }}
                              className="px-2 py-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 text-[11px] font-medium text-slate-700 dark:text-slate-200 flex items-center gap-1"
                            >
                              <Reply className="w-3 h-3" /> Responder
                            </button>
                          )}
                          {writable && channels.length > 1 && (
                            <button
                              type="button"
                              onClick={() => {
                                setForwardTargetMsg(msg);
                                setActiveMsgActionsId(null);
                              }}
                              className="px-2 py-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 text-[11px] font-medium text-slate-700 dark:text-slate-200 flex items-center gap-1"
                            >
                              <Forward className="w-3 h-3" /> Reenviar
                            </button>
                          )}
                          {writable && (
                            <button
                              type="button"
                              onClick={() => {
                                void togglePinChatMessage(msg.id);
                                setActiveMsgActionsId(null);
                              }}
                              className="px-2 py-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 text-[11px] font-medium text-slate-700 dark:text-slate-200 flex items-center gap-1"
                            >
                              {msg.pinned ? <PinOff className="w-3 h-3" /> : <Pin className="w-3 h-3" />}
                              {msg.pinned ? 'Desfijar' : 'Fijar'}
                            </button>
                          )}
                          {writable && isOwn && msg.messageType === 'text' && (
                            <button
                              type="button"
                              onClick={() => {
                                setReplyTarget(null);
                                setEditingTarget(msg);
                                setComposerText(msg.text);
                                setActiveMsgActionsId(null);
                                inputRef.current?.focus();
                              }}
                              className="px-2 py-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 text-[11px] font-medium text-slate-700 dark:text-slate-200 flex items-center gap-1"
                            >
                              <Edit3 className="w-3 h-3" /> Editar
                            </button>
                          )}
                          {writable && isOwn && (
                            <button
                              type="button"
                              onClick={() => {
                                void deleteChatMessage(msg.id, false);
                                setActiveMsgActionsId(null);
                              }}
                              className="px-2 py-1 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/50 text-[11px] font-medium text-rose-600 dark:text-rose-400 flex items-center gap-1"
                            >
                              <Trash2 className="w-3 h-3" /> Eliminar
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* Composer Area */}
            <div className="bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 p-2.5 sm:p-3 space-y-2 shrink-0">
              {chatError && (
                <div className="px-3 py-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300 flex items-center justify-between gap-2">
                  <span>{chatError}</span>
                  <button type="button" onClick={() => setChatError(null)} className="p-0.5">
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {/* Reply / Edit Banner */}
              {(replyTarget || editingTarget) && (
                <div className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-between gap-2 border-l-2 border-emerald-500">
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold accent-text truncate">
                      {editingTarget
                        ? 'Editando tu mensaje'
                        : `Respondiendo a ${replyTarget?.senderName}`}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {editingTarget ? editingTarget.text : messagePreviewText(replyTarget!)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setReplyTarget(null);
                      if (editingTarget) {
                        setEditingTarget(null);
                        setComposerText('');
                      }
                    }}
                    className="p-1 text-slate-400 hover:text-slate-600"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}

              {/* Staged Attachment Preview */}
              {stagedAttachment && (
                <div className="px-3 py-2 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    {stagedAttachment.isImage ? (
                      <img
                        src={stagedAttachment.dataUrl}
                        alt={stagedAttachment.fileName}
                        className="w-10 h-10 rounded-lg object-cover shrink-0"
                      />
                    ) : (
                      <div className="w-10 h-10 rounded-lg bg-white dark:bg-slate-800 flex items-center justify-center shrink-0">
                        <FileText className="w-5 h-5 accent-text" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-800 dark:text-slate-200 truncate">
                        {stagedAttachment.fileName}
                      </p>
                      <p className="text-[10px] text-slate-500">Listo para enviar (puedes agregar un comentario)</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setStagedAttachment(null)}
                    className="p-1 text-slate-400 hover:text-rose-600"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}

              {/* Forward Message Destination Picker */}
              {forwardTargetMsg && (
                <div className="px-3 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[11px] font-bold accent-text truncate">
                      Reenviar mensaje a otro chat: “{messagePreviewText(forwardTargetMsg).slice(0, 48)}”
                    </p>
                    <button
                      type="button"
                      onClick={() => setForwardTargetMsg(null)}
                      className="p-0.5 text-slate-400 hover:text-slate-600"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {channels
                      .filter((c) => c.channelId !== activeChannel.channelId)
                      .map((dest) => (
                        <button
                          key={dest.channelId}
                          type="button"
                          disabled={sending}
                          onClick={() => void handleForwardMessage(forwardTargetMsg, dest)}
                          className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-teal-500 disabled:opacity-50"
                        >
                          {dest.title}
                        </button>
                      ))}
                  </div>
                </div>
              )}

              {/* Quick @Mention Member Bar */}
              {mentionMenuOpen && activeMembers.length > 0 && (
                <div className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] text-slate-500 px-1">Mencionar:</span>
                  {activeMembers.map((m) => (
                    <button
                      key={m.uid}
                      type="button"
                      onClick={() => {
                        setComposerText((prev) => `${prev}${prev && !prev.endsWith(' ') ? ' ' : ''}@${m.displayName.split(' ')[0]} `);
                        setMentionMenuOpen(false);
                        inputRef.current?.focus();
                      }}
                      className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-teal-500"
                    >
                      @{m.displayName}
                    </button>
                  ))}
                </div>
              )}

              {/* Emoji Picker Popover */}
              {emojiMenuOpen && (
                <div className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 grid grid-cols-8 sm:grid-cols-12 gap-1">
                  {COMPOSER_EMOJIS.map((em) => (
                    <button
                      key={em}
                      type="button"
                      onClick={() => setComposerText((prev) => `${prev}${em}`)}
                      className="h-8 rounded-lg hover:bg-white dark:hover:bg-slate-800 text-base flex items-center justify-center"
                    >
                      {em}
                    </button>
                  ))}
                </div>
              )}

              {!writable ? (
                <p className="text-center text-xs text-slate-500 py-1.5">
                  Tienes permiso de solo lectura en Mensajes.
                </p>
              ) : recording ? (
                <div className="flex items-center justify-between gap-3 px-3 py-2 rounded-xl bg-rose-50 dark:bg-rose-950/35 border border-rose-200 dark:border-rose-800">
                  <div className="flex items-center gap-2.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-rose-600 shrink-0" />
                    <span className="text-xs font-semibold text-rose-700 dark:text-rose-300 tabular-nums">
                      Grabando nota de voz · {formatDurationSec(recordingSec)}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={cancelVoiceRecording}
                      className="px-3 min-h-[36px] rounded-xl border border-rose-200 dark:border-rose-800 text-xs font-medium text-rose-600 hover:bg-rose-100/70"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      onClick={() => void finishAndSendVoiceRecording()}
                      className="px-3.5 min-h-[36px] rounded-xl accent-bg text-white text-xs font-semibold flex items-center gap-1.5"
                    >
                      <Square className="w-3 h-3 fill-current" />
                      Enviar audio
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleSend} className="flex items-end gap-1.5 sm:gap-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept={DEFAULT_ATTACHMENT_ACCEPT}
                    onChange={handleFilePicked}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setMentionMenuOpen(false);
                      setEmojiMenuOpen((prev) => !prev);
                    }}
                    className="min-w-[38px] min-h-[40px] rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center shrink-0"
                    title="Emojis"
                    aria-label="Insertar emoji"
                  >
                    <Smile className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEmojiMenuOpen(false);
                      setMentionMenuOpen((prev) => !prev);
                    }}
                    className="min-w-[38px] min-h-[40px] rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center shrink-0"
                    title="Mencionar integrante"
                    aria-label="Mencionar integrante"
                  >
                    <AtSign className="w-4 h-4" />
                  </button>

                  {!editingTarget && (
                    <button
                      type="button"
                      disabled={preparingFile || sending}
                      onClick={() => fileInputRef.current?.click()}
                      className="min-w-[40px] min-h-[40px] rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center shrink-0 disabled:opacity-50"
                      title="Adjuntar foto, PDF o documento"
                      aria-label="Adjuntar archivo"
                    >
                      {preparingFile ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Paperclip className="w-5 h-5" />
                      )}
                    </button>
                  )}

                  <textarea
                    ref={inputRef}
                    rows={1}
                    value={composerText}
                    onChange={(e) => setComposerText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        void handleSend();
                      }
                    }}
                    placeholder={
                      editingTarget
                        ? 'Edita tu mensaje...'
                        : stagedAttachment
                        ? 'Agrega un comentario opcional...'
                        : 'Escribe un mensaje...'
                    }
                    className="flex-1 min-h-[40px] max-h-28 resize-none rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500"
                  />

                  {composerText.trim() || stagedAttachment || editingTarget ? (
                    <button
                      type="submit"
                      disabled={sending}
                      className="min-w-[42px] min-h-[40px] px-3.5 rounded-xl accent-bg text-white flex items-center justify-center gap-1.5 font-medium text-xs shrink-0 disabled:opacity-50"
                      aria-label="Enviar mensaje"
                    >
                      {sending ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Send className="w-4 h-4" />
                      )}
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={sending}
                      onClick={() => void startVoiceRecording()}
                      className="min-w-[42px] min-h-[40px] rounded-xl accent-bg text-white flex items-center justify-center shrink-0 disabled:opacity-50"
                      title="Grabar nota de voz"
                      aria-label="Grabar nota de voz"
                    >
                      <Mic className="w-4 h-4" />
                    </button>
                  )}
                </form>
              )}
            </div>
          </>
        )}
      </section>

      {viewerModal && (
        <AttachmentViewerModal
          title={viewerModal.title}
          fileName={viewerModal.fileName}
          url={viewerModal.url}
          onClose={() => setViewerModal(null)}
        />
      )}
    </div>
  );
};
