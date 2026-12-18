from typing import Optional


class UsbMicroscopeClient:
    """OpenCV UVC interface for USB digital microscope."""

    def __init__(self, device_index: int = 0):
        self.device_index = device_index
        self.cap = None

    def connect(self) -> bool:
        import cv2  # type: ignore

        self.cap = cv2.VideoCapture(self.device_index)
        return bool(self.cap and self.cap.isOpened())

    def capture_frame(self, out_path: str) -> Optional[str]:
        import cv2  # type: ignore

        if self.cap is None or not self.cap.isOpened():
            return None
        ok, frame = self.cap.read()
        if not ok:
            return None
        cv2.imwrite(out_path, frame)
        return out_path

    def disconnect(self) -> None:
        if self.cap is not None:
            self.cap.release()
            self.cap = None
