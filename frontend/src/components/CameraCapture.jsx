import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import Webcam from 'react-webcam';

const CameraCapture = forwardRef(function CameraCapture(
    { aspectClass = 'aspect-[4/3] sm:aspect-video', showGuide = true, onReadyChange },
    ref
) {
    const webcamRef = useRef(null);
    const fileInputRef = useRef(null);

    const [facingMode, setFacingMode] = useState('user');
    const [devices, setDevices] = useState([]);
    const [selectedDeviceId, setSelectedDeviceId] = useState('');
    const [cameraReady, setCameraReady] = useState(false);
    const [cameraError, setCameraError] = useState('');
    const [fallbackFile, setFallbackFile] = useState(null);
    const [fallbackPreview, setFallbackPreview] = useState('');
    const [streamKey, setStreamKey] = useState(0);

    const isSecure =
        window.isSecureContext ||
        window.location.hostname === 'localhost' ||
        window.location.hostname === '127.0.0.1';

    useEffect(() => {
        if (!navigator.mediaDevices?.enumerateDevices) return;
        let active = true;
        navigator.mediaDevices
            .enumerateDevices()
            .then((all) => {
                if (!active) return;
                const videoInputs = all.filter((d) => d.kind === 'videoinput');
                setDevices(videoInputs);
            })
            .catch(() => {});
        return () => {
            active = false;
        };
    }, [cameraReady]);

    useEffect(() => {
        return () => {
            if (fallbackPreview) URL.revokeObjectURL(fallbackPreview);
        };
    }, [fallbackPreview]);

    const notifyReady = (ready) => {
        setCameraReady(ready);
        if (onReadyChange) onReadyChange(ready);
    };

    useImperativeHandle(ref, () => ({
        async captureBlob() {
            if (fallbackFile) {
                return fallbackFile;
            }
            const screenshot = webcamRef.current?.getScreenshot();
            if (!screenshot) {
                throw new Error('Camera frame unavailable. Allow camera permissions or use Upload Photo.');
            }
            const res = await fetch(screenshot);
            return await res.blob();
        },
        clearFallback() {
            if (fallbackPreview) URL.revokeObjectURL(fallbackPreview);
            setFallbackFile(null);
            setFallbackPreview('');
        },
    }));

    const handleUserMedia = () => {
        setCameraError('');
        notifyReady(true);
    };

    const handleUserMediaError = (err) => {
        notifyReady(false);
        if (!isSecure) {
            setCameraError('Camera access requires HTTPS. Open this app via an HTTPS URL.');
            return;
        }
        const name = err?.name || '';
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
            setCameraError('Camera permission denied. Allow camera access in your browser settings.');
        } else if (name === 'NotReadableError' || name === 'TrackStartError') {
            setCameraError('Camera is in use by another application. Close it or use Upload Photo.');
        } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
            setCameraError('No camera detected on this device. Use Upload Photo below.');
        } else {
            setCameraError('Unable to start live camera. Retry or use Upload Photo below.');
        }
    };

    const toggleFacingMode = () => {
        setSelectedDeviceId('');
        setFacingMode((prev) => (prev === 'user' ? 'environment' : 'user'));
        notifyReady(false);
        setStreamKey((k) => k + 1);
    };

    const handleFileSelect = (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        if (fallbackPreview) URL.revokeObjectURL(fallbackPreview);
        setFallbackFile(file);
        setFallbackPreview(URL.createObjectURL(file));
        if (onReadyChange) onReadyChange(true);
    };

    const clearFallback = () => {
        if (fallbackPreview) URL.revokeObjectURL(fallbackPreview);
        setFallbackFile(null);
        setFallbackPreview('');
        if (fileInputRef.current) fileInputRef.current.value = '';
        if (onReadyChange) onReadyChange(cameraReady);
    };

    const retryCamera = () => {
        clearFallback();
        setCameraError('');
        notifyReady(false);
        setStreamKey((k) => k + 1);
    };

    const videoConstraints = selectedDeviceId
        ? { deviceId: { exact: selectedDeviceId }, width: { ideal: 720 }, height: { ideal: 720 } }
        : { facingMode, width: { ideal: 720 }, height: { ideal: 720 } };

    return (
        <div className="space-y-2.5">
            <div className={`relative w-full ${aspectClass} bg-slate-950 rounded-xl overflow-hidden border-2 border-slate-300`}>
                {fallbackPreview ? (
                    <img
                        src={fallbackPreview}
                        alt="Captured face preview"
                        className="w-full h-full object-cover"
                    />
                ) : cameraError ? (
                    <div className="w-full h-full flex flex-col items-center justify-center p-4 text-center text-white bg-slate-900">
                        <p className="text-xs sm:text-sm text-rose-300 font-medium mb-3 max-w-xs">{cameraError}</p>
                        <div className="flex flex-wrap justify-center gap-2">
                            <button
                                type="button"
                                onClick={retryCamera}
                                className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 rounded-lg text-xs font-semibold"
                            >
                                Retry Camera
                            </button>
                            <button
                                type="button"
                                onClick={() => fileInputRef.current?.click()}
                                className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 rounded-lg text-xs font-semibold"
                            >
                                Take / Upload Photo
                            </button>
                        </div>
                    </div>
                ) : (
                    <>
                        <Webcam
                            key={streamKey}
                            ref={webcamRef}
                            audio={false}
                            mirrored={facingMode === 'user' && !selectedDeviceId}
                            playsInline={true}
                            screenshotFormat="image/jpeg"
                            screenshotQuality={0.9}
                            className="w-full h-full object-cover"
                            videoConstraints={videoConstraints}
                            onUserMedia={handleUserMedia}
                            onUserMediaError={handleUserMediaError}
                        />
                        {showGuide && (
                            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                                <div className="w-40 h-52 sm:w-44 sm:h-56 border-2 border-dashed border-emerald-400/80 rounded-full shadow-[0_0_0_9999px_rgba(15,23,42,0.18)]" />
                            </div>
                        )}
                        <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5 bg-slate-900/75 text-white px-2.5 py-1 rounded-full text-[11px] font-medium">
                            <span className={`w-2 h-2 rounded-full ${cameraReady ? 'bg-emerald-400' : 'bg-amber-400 animate-pulse'}`} />
                            {cameraReady ? 'Camera Ready' : 'Starting Camera...'}
                        </div>
                    </>
                )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                    {!fallbackPreview && (
                        <button
                            type="button"
                            onClick={toggleFacingMode}
                            className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-lg border border-slate-300 transition"
                        >
                            Flip Camera ({facingMode === 'user' ? 'Front' : 'Back'})
                        </button>
                    )}

                    {devices.length > 1 && !fallbackPreview && (
                        <select
                            aria-label="Select camera device"
                            value={selectedDeviceId}
                            onChange={(e) => {
                                setSelectedDeviceId(e.target.value);
                                notifyReady(false);
                                setStreamKey((k) => k + 1);
                            }}
                            className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-slate-700 text-xs max-w-[180px]"
                        >
                            <option value="">Auto Camera</option>
                            {devices.map((d, idx) => (
                                <option key={d.deviceId || idx} value={d.deviceId}>
                                    {d.label || `Camera ${idx + 1}`}
                                </option>
                            ))}
                        </select>
                    )}
                </div>

                <div className="flex items-center gap-2">
                    {fallbackPreview ? (
                        <button
                            type="button"
                            onClick={clearFallback}
                            className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-lg border border-slate-300"
                        >
                            Use Live Camera
                        </button>
                    ) : (
                        <button
                            type="button"
                            onClick={() => fileInputRef.current?.click()}
                            className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-lg border border-slate-300"
                        >
                            Upload Photo
                        </button>
                    )}
                </div>

                <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    capture={facingMode}
                    onChange={handleFileSelect}
                    className="hidden"
                />
            </div>
        </div>
    );
});

export default CameraCapture;
