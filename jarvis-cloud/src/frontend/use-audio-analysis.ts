import { useEffect, useRef, useState } from "react";
import { getConversation } from "./conversation";

export function useAudioAnalysis(isConnected: boolean) {
  const [inputLevel, setInputLevel] = useState(0);
  const [outputLevel, setOutputLevel] = useState(0);
  const rafRef = useRef<number>(0);

  useEffect(() => {
    if (!isConnected) {
      setInputLevel(0);
      setOutputLevel(0);
      return;
    }

    function analyze() {
      const conv = getConversation();
      if (conv) {
        const inputData = conv.getInputByteFrequencyData();
        const outputData = conv.getOutputByteFrequencyData();

        if (inputData && inputData.length > 0) {
          const avg =
            inputData.reduce((sum: number, v: number) => sum + v, 0) /
            inputData.length;
          setInputLevel(avg / 255);
        }

        if (outputData && outputData.length > 0) {
          const avg =
            outputData.reduce((sum: number, v: number) => sum + v, 0) /
            outputData.length;
          setOutputLevel(avg / 255);
        }
      }
      rafRef.current = requestAnimationFrame(analyze);
    }

    rafRef.current = requestAnimationFrame(analyze);
    return () => cancelAnimationFrame(rafRef.current);
  }, [isConnected]);

  return { inputLevel, outputLevel };
}
