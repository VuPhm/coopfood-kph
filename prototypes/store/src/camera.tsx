import { CameraOff } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Modal } from "./controls";
import { sampleBarcode } from "./model";

type Props = { onClose: () => void; opener?: HTMLElement | null } & (
  { mode: "barcode"; onScan: (barcode: string) => void }
  | { mode: "photo"; onCapture: (file: File) => void }
);

export function Camera(props: Props) {
  const video = useRef<HTMLVideoElement>(null);
  const scan = useRef<(barcode: string) => void>(() => {});
  if (props.mode === "barcode") scan.current = props.onScan;
  const [message, setMessage] = useState("");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const target = video.current!;
    let cancelled = false;
    let stream: MediaStream | undefined;
    let stopDecode: (() => void) | undefined;
    const stopTracks = () => stream?.getTracks().forEach(track => track.stop());

    async function start() {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
        if (cancelled) { stopTracks(); return; }
        target.srcObject = stream;
        await target.play();
        if (cancelled) return;
        if (props.mode === "barcode") {
          const { BrowserMultiFormatReader } = await import("@zxing/library");
          if (cancelled) return;
          const reader = new BrowserMultiFormatReader();
          stopDecode = () => reader.reset();
          await reader.decodeFromStream(stream, target, result => {
            if (result && !cancelled) scan.current(result.getText());
          });
        }
        if (!cancelled) setReady(true);
      } catch {
        stopTracks();
        if (!cancelled) setMessage(props.mode === "barcode"
          ? "Không mở được camera. Kiểm tra quyền camera hoặc dùng mã mẫu."
          : "Không mở được camera. Kiểm tra quyền camera hoặc đóng để thêm ảnh từ tệp.");
      }
    }

    void start();
    return () => {
      cancelled = true;
      stopDecode?.();
      stopTracks();
      target.srcObject = null;
    };
  }, [props.mode]);

  function capture() {
    if (props.mode !== "photo" || !video.current?.videoWidth) return;
    const frame = video.current;
    const canvas = document.createElement("canvas");
    canvas.width = frame.videoWidth;
    canvas.height = frame.videoHeight;
    canvas.getContext("2d")?.drawImage(frame, 0, 0);
    canvas.toBlob(blob => {
      if (blob && frame.isConnected) props.onCapture(new File([blob], "Ảnh camera.jpg", { type: "image/jpeg" }));
    }, "image/jpeg", 0.9);
  }

  const footer = props.mode === "barcode"
    ? <button type="button" onClick={() => props.onScan(sampleBarcode)}>Dùng mã mẫu</button>
    : <button className="primary" type="button" disabled={!ready} onClick={capture}>Chụp ảnh</button>;
  return <Modal title={props.mode === "barcode" ? "Quét mã vạch" : "Chụp ảnh minh chứng"} onClose={props.onClose} opener={props.opener} footer={footer}>
    <div className="camera-stage">
      <video ref={video} className="camera-feed" hidden={Boolean(message)} muted playsInline />
      {message ? <div className="camera-denied" role="alert">
        <CameraOff size={24} aria-hidden /><p>{message}</p>
      </div> : <p className="camera-status" role="status">
        {ready ? (props.mode === "barcode" ? "Đưa mã vạch vào khung hình." : "Đưa hàng hóa vào khung hình.") : "Đang mở camera…"}
      </p>}
    </div>
  </Modal>;
}
