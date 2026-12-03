interface Window {
  webkitAudioContext?: typeof AudioContext;
}

interface Navigator {
  audioSession?: {
    type: string;
  };
}
