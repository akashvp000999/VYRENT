import { useEffect, useRef, useState } from 'react';
import { Mic, Square, X } from 'lucide-react';
import type { MediaFileItem, PersonProfile } from '../../types/vault';
import { putFileBlob } from '../../utils/fileStore';
import { createId } from '../../utils/linkParser';
import { triggerHaptic } from '../../utils/haptics';

interface VoiceNoteSheetProps {
  open: boolean;
  people: PersonProfile[];
  initialPersonId?: string;
  onClose: () => void;
  onSaveFile: (file: MediaFileItem) => void;
  onToast: (message: string) => void;
}

export function VoiceNoteSheet({
  open,
  people,
  initialPersonId,
  onClose,
  onSaveFile,
  onToast,
}: VoiceNoteSheetProps) {
  const activePeople = people.filter((p) => !p.isDeleted);
  const [title, setTitle] = useState('');
  const [personId, setPersonId] = useState(
    initialPersonId || activePeople[0]?.id || ''
  );
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [audioDataUrl, setAudioDataUrl] = useState<string | null>(null);
  const [audioSizeBytes, setAudioSizeBytes] = useState(0);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!open) {
      if (timerRef.current) window.clearInterval(timerRef.current);
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        recorderRef.current.stop();
      }
      setRecording(false);
      setSeconds(0);
      setErrorMsg(null);
      setAudioDataUrl(null);
      setAudioSizeBytes(0);
      setTitle('');
    } else {
      setPersonId(initialPersonId || activePeople[0]?.id || '');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialPersonId]);

  if (!open) return null;

  const selectedId = activePeople.some((p) => p.id === personId)
    ? personId
    : activePeople[0]?.id || '';

  const startRecording = async () => {
    setErrorMsg(null);
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      setErrorMsg('Microphone recording is not supported in this browser view.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: 'audio/webm' });
        setAudioSizeBytes(blob.size);
        const reader = new FileReader();
        reader.onload = () => {
          if (typeof reader.result === 'string') {
            setAudioDataUrl(reader.result);
          }
        };
        reader.readAsDataURL(blob);
      };
      recorderRef.current = recorder;
      recorder.start();
      setRecording(true);
      setSeconds(0);
      triggerHaptic('medium', true);
      timerRef.current = window.setInterval(() => {
        setSeconds((s) => s + 1);
      }, 1000);
    } catch {
      setErrorMsg(
        'Microphone permission was denied or blocked in this view.'
      );
      triggerHaptic('error', true);
    }
  };

  const stopRecording = () => {
    if (timerRef.current) window.clearInterval(timerRef.current);
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
    setRecording(false);
    triggerHaptic('success', true);
  };

  const handleSave = async () => {
    if (!selectedId) {
      setErrorMsg('Select a person to attach this voice note.');
      return;
    }
    if (!audioDataUrl) {
      setErrorMsg('Record a voice note first.');
      return;
    }
    const cleanName =
      title.trim() ||
      `Voice Note ${new Date().toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      })}`;
    const fileId = createId();
    await putFileBlob(fileId, audioDataUrl);
    onSaveFile({
      id: fileId,
      name: cleanName.endsWith('.webm') ? cleanName : `${cleanName}.webm`,
      sizeBytes: audioSizeBytes,
      mimeType: 'audio/webm',
      category: 'audio',
      uploadedAt: new Date().toISOString(),
      personId: selectedId,
      previewBase64: audioDataUrl,
      dataBase64: audioDataUrl,
      isDeleted: false,
    });
    triggerHaptic('success', true);
    onToast('Voice note saved for person');
    onClose();
  };

  const fmtTime = (s: number) =>
    `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(
      2,
      '0'
    )}`;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="voice-note-title"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-[#111111] border border-[#242424] rounded-t-[24px] sm:rounded-[24px] px-5 pt-4 pb-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-9 h-1 rounded-full bg-[#3A3A3C] mx-auto mb-4" />
        <div className="flex items-center justify-between mb-4">
          <h2 id="voice-note-title" className="text-lg font-semibold text-white">
            Voice Note
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close voice note"
            className="p-1.5 rounded-full text-[#8E8E93] hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Voice note title (optional)"
          className="w-full bg-[#1A1A1A] border border-[#2C2C2E] focus:border-white rounded-xl px-4 py-3 text-sm text-white placeholder-[#6E6E73] outline-none"
        />

        <label
          htmlFor="voice-person-select"
          className="block text-xs text-[#8E8E93] mt-3 mb-1.5"
        >
          Person (required)
        </label>
        {activePeople.length === 0 ? (
          <p className="text-xs text-amber-400">
            Add a person first before saving a voice note.
          </p>
        ) : (
          <select
            id="voice-person-select"
            value={selectedId}
            onChange={(e) => setPersonId(e.target.value)}
            aria-label="Person for voice note"
            className="w-full bg-[#1A1A1A] border border-[#2C2C2E] rounded-xl px-4 py-3 text-sm text-white outline-none"
          >
            {activePeople.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        )}

        <div className="my-6 flex flex-col items-center">
          <button
            type="button"
            onClick={recording ? stopRecording : startRecording}
            aria-label={recording ? 'Stop recording' : 'Start recording'}
            className={`w-20 h-20 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
              recording
                ? 'bg-red-500 text-white'
                : 'bg-white text-black hover:bg-[#E5E5EA]'
            }`}
          >
            {recording ? (
              <Square className="w-7 h-7 fill-white" />
            ) : (
              <Mic className="w-8 h-8" />
            )}
          </button>
          <span className="mt-3 text-sm font-mono text-[#C7C7CC]">
            {recording
              ? `Recording ${fmtTime(seconds)}`
              : audioDataUrl
              ? `Recorded ${fmtTime(seconds)}`
              : 'Tap mic to record'}
          </span>
        </div>

        {audioDataUrl && (
          <audio controls src={audioDataUrl} className="w-full mb-4" />
        )}

        {errorMsg && (
          <p className="text-xs text-red-400 text-center mb-4">{errorMsg}</p>
        )}

        <div className="flex gap-3">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 py-3 rounded-[14px] bg-[#1A1A1A] border border-[#2C2C2E] text-white font-medium cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="flex-1 py-3 rounded-[14px] bg-white text-black font-semibold cursor-pointer disabled:opacity-50"
            disabled={!audioDataUrl || !selectedId}
          >
            Save Note
          </button>
        </div>
      </div>
    </div>
  );
}
