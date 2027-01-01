import { Volume2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { usePlayer } from '@/lib/player';

export function Pronounce({ text }: { text: string }) {
  function speak() {
    const synth = window.speechSynthesis;
    const voice = synth?.getVoices().find(v => v.localService && /^de(-|$)/i.test(v.lang));
    if (!synth || !voice) {
      toast.error('Keine deutsche Stimme auf diesem Gerät verfügbar.');
      return;
    }
    usePlayer.getState().el?.pause();
    synth.cancel();
    const speech = new SpeechSynthesisUtterance(text);
    speech.voice = voice;
    speech.lang = voice.lang;
    speech.rate = 0.9;
    speech.onerror = event => {
      if (!['canceled', 'interrupted'].includes(event.error)) toast.error('Aussprache nicht verfügbar.');
    };
    synth.speak(speech);
  }
  return <Button type="button" size="icon-sm" variant="ghost" aria-label="Vorlesen" title="Vorlesen" onClick={speak}><Volume2 /></Button>;
}
