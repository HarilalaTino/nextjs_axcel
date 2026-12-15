"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslations } from "next-intl";
import { Camera, CloudUpload, Eye, FileText, Trash2, X } from "lucide-react";
import type { CourierSourceDocument } from "./courier-cart-types";
import { getSourceDocument, SourceDocumentLimitError } from "./courier-source-storage";

const SOURCE_MAX_FILE_SIZE = 5 * 1024 * 1024;
const SOURCE_ALLOWED_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "application/pdf",
]);

export function SourceDocumentUpload({
  slug,
  documents,
  storageError,
  requiredMissing,
  onUpload,
  onRemove,
}: {
  slug: string;
  documents: CourierSourceDocument[];
  storageError: boolean;
  requiredMissing: boolean;
  onUpload: (slug: string, files: File[]) => Promise<void>;
  onRemove: (slug: string, id: string) => Promise<void>;
}) {
  const t = useTranslations("CourierCart");
  const fileInputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const cameraStreamRef = useRef<MediaStream | null>(null);
  const cameraMountedRef = useRef(true);
  const [error, setError] = useState<
    "invalidFiles" | "totalSizeExceeded" | "uploadFailed" | "viewFailed" | null
  >(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [preview, setPreview] = useState<{
    name: string;
    url: string;
    resourceUrl?: string;
  } | null>(null);

  const stopCamera = useCallback(() => {
    cameraStreamRef.current?.getTracks().forEach((track) => track.stop());
    cameraStreamRef.current = null;
    setIsCameraOpen(false);
    setCameraError(null);
  }, []);

  useEffect(() => {
    cameraMountedRef.current = true;
    return () => {
      cameraMountedRef.current = false;
      cameraStreamRef.current?.getTracks().forEach((track) => track.stop());
      cameraStreamRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!isCameraOpen || !videoRef.current || !cameraStreamRef.current) return;
    const video = videoRef.current;
    video.srcObject = cameraStreamRef.current;
    return () => {
      video.srcObject = null;
    };
  }, [isCameraOpen]);

  useEffect(() => {
    if (!isCameraOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") stopCamera();
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [isCameraOpen, stopCamera]);

  useEffect(() => {
    if (!preview) return;

    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setPreview(null);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => {
      window.removeEventListener("keydown", closeOnEscape);
      URL.revokeObjectURL(preview.url);
      if (preview.resourceUrl) URL.revokeObjectURL(preview.resourceUrl);
    };
  }, [preview]);

  const processFiles = async (files: File[]) => {
    setError(null);
    if (files.length === 0) return;

    const validFiles = files.filter((file) => {
      const extension = file.name.split(".").pop()?.toLowerCase();
      const supportedExtension = ["jpg", "jpeg", "png", "pdf"].includes(
        extension ?? "",
      );
      const supportedType = !file.type || SOURCE_ALLOWED_TYPES.has(file.type);
      return (
        supportedExtension && supportedType && file.size <= SOURCE_MAX_FILE_SIZE
      );
    });

    try {
      if (validFiles.length > 0) await onUpload(slug, validFiles);
      if (validFiles.length !== files.length) setError("invalidFiles");
    } catch (uploadError) {
      if (uploadError instanceof SourceDocumentLimitError) {
        setError("totalSizeExceeded");
        return;
      }
      console.error(
        `Unable to save source documents for courier item "${slug}".`,
        uploadError,
      );
      setError("uploadFailed");
    }
  };

  const handleUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const files = Array.from(input.files ?? []);
    input.value = "";
    void processFiles(files);
  };

  const openCamera = async () => {
    setCameraError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError(t("cameraUnavailable"));
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: "environment" } },
      });
      if (!cameraMountedRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      cameraStreamRef.current = stream;
      setIsCameraOpen(true);
    } catch (cameraAccessError) {
      console.error(
        `Unable to access the camera for courier item "${slug}".`,
        cameraAccessError,
      );
      setCameraError(t("cameraAccessError"));
    }
  };

  const capturePhoto = () => {
    setCameraError(null);
    const video = videoRef.current;
    if (!video || video.videoWidth === 0 || video.videoHeight === 0) {
      setCameraError(t("cameraNotReady"));
      return;
    }

    const scale = Math.min(
      1,
      1920 / Math.max(video.videoWidth, video.videoHeight),
    );
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    const context = canvas.getContext("2d");
    if (!context) {
      setCameraError(t("cameraCaptureError"));
      return;
    }

    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          setCameraError(t("cameraCaptureError"));
          return;
        }
        const file = new File([blob], `courier-document-${Date.now()}.jpg`, {
          type: "image/jpeg",
        });
        stopCamera();
        void processFiles([file]);
      },
      "image/jpeg",
      0.9,
    );
  };

  const handleDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    void processFiles(Array.from(event.dataTransfer.files));
  };

  const handleRemove = async (id: string) => {
    setError(null);
    try {
      await onRemove(slug, id);
    } catch (removeError) {
      console.error(
        `Unable to remove a source document for courier item "${slug}".`,
        removeError,
      );
      setError("uploadFailed");
    }
  };

  const handleView = async (id: string) => {
    setError(null);
    try {
      const document = await getSourceDocument(id);
      if (!document) throw new Error("Source document was not found");
      const isImage = /\.(jpg|jpeg|png)$/i.test(document.name);
      const resourceUrl = isImage
        ? URL.createObjectURL(document.file)
        : undefined;
      const url = resourceUrl
        ? URL.createObjectURL(
            new Blob(
              [
                `<html><head><style>html,body{width:100%;height:100%;margin:0}body{display:flex;align-items:center;justify-content:center;background:#fff}img{max-width:100%;max-height:100%;object-fit:contain}</style></head><body><img src="${resourceUrl}" alt=""></body></html>`,
              ],
              { type: "text/html" },
            ),
          )
        : URL.createObjectURL(document.file);
      setPreview({
        name: document.name,
        url,
        resourceUrl,
      });
    } catch (viewError) {
      console.error(
        `Unable to display a source document for courier item "${slug}".`,
        viewError,
      );
      setError("viewFailed");
    }
  };

  return (
    <div className="w-72 max-w-full space-y-2">
      {requiredMissing && (
        <p role="alert" className="text-xs font-medium text-red-600">
          {t("sourceDocumentRequired")}
        </p>
      )}
      <div
        onDragEnter={(event) => {
          event.preventDefault();
          setIsDragging(true);
        }}
        onDragOver={(event) => event.preventDefault()}
        onDragLeave={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node)) {
            setIsDragging(false);
          }
        }}
        onDrop={handleDrop}
        className={`rounded-lg border border-dashed p-2 text-center transition-colors focus-within:ring-2 focus-within:ring-primary focus-within:ring-offset-2 ${
          isDragging
            ? "border-primary bg-primary/10"
            : requiredMissing
              ? "border-red-300 bg-red-50"
              : "border-slate-200 bg-slate-50/70 hover:border-primary/50 hover:bg-primary/[0.03]"
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf"
          onChange={handleUpload}
          className="sr-only"
          tabIndex={-1}
          aria-label={t("sourceDocuments")}
        />
        <p className="text-[11px] font-medium text-primary">
          {t("dropFilesHere")}
        </p>
        <p className="mt-0.5 text-[10px] leading-4 text-slate-500">
          {t("sourceDocumentsHelp")}
        </p>
        <div className="mt-2 flex gap-1">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex min-w-0 flex-1 items-center justify-center gap-1 rounded-md bg-primary px-2 py-1.5 text-[10px] font-semibold text-white shadow-sm transition hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary focus-visible:ring-offset-2"
          >
            <CloudUpload className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate">{t("browseFiles")}</span>
          </button>
          <button
            type="button"
            onClick={() => void openCamera()}
            className="inline-flex min-w-0 flex-1 items-center justify-center gap-1 rounded-md border border-primary px-2 py-1.5 text-[10px] font-semibold text-primary transition hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary focus-visible:ring-offset-2"
          >
            <Camera className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate">{t("takePhoto")}</span>
          </button>
        </div>
      </div>
      {storageError && (
        <p role="status" className="text-[11px] text-red-600">
          {t("storageUnavailable")}
        </p>
      )}
      {error && (
        <p role="status" className="text-[11px] text-red-600">
          {t(error)}
        </p>
      )}
      {cameraError && !isCameraOpen && (
        <p role="alert" className="text-[11px] text-red-600">
          {cameraError}
        </p>
      )}
      {documents.length > 0 && (
        <ul className="space-y-1">
          {documents.map((document) => (
            <li
              key={document.id}
              className="flex items-center justify-between gap-1 rounded-md border border-slate-200 bg-white px-1.5 py-1"
            >
              <span className="flex min-w-0 items-center gap-1.5">
                <FileText className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
                <span className="truncate text-[10px] font-medium text-primary">
                  {document.name}
                </span>
              </span>
              <span className="flex shrink-0 items-center">
                <button
                  type="button"
                  onClick={() => void handleView(document.id)}
                  className="rounded p-1 text-primary transition hover:bg-primary/10"
                  aria-label={`${t("view")} ${document.name}`}
                  title={t("view")}
                >
                  <Eye className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => void handleRemove(document.id)}
                  className="rounded p-1 text-red-600 transition hover:bg-red-50"
                  aria-label={`${t("remove")} ${document.name}`}
                  title={t("remove")}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}
      {isCameraOpen &&
        typeof document !== "undefined" &&
        createPortal(
          <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm">
            <section
              role="dialog"
              aria-modal="true"
              aria-labelledby="courier-camera-title"
              className="w-full max-w-xl rounded-2xl bg-white p-4 shadow-2xl sm:p-6"
            >
              <div className="mb-4 flex items-center justify-between gap-4">
                <h2
                  id="courier-camera-title"
                  className="text-lg font-bold text-primary"
                >
                  {t("cameraTitle")}
                </h2>
                <button
                  type="button"
                  onClick={stopCamera}
                  className="rounded-lg p-2 text-slate-500 transition hover:bg-slate-100 hover:text-primary"
                  aria-label={t("cancelCamera")}
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <video
                ref={videoRef}
                autoPlay
                muted
                playsInline
                aria-label={t("cameraPreview")}
                className="max-h-[65vh] w-full rounded-lg bg-black object-contain"
              />
              {cameraError && (
                <p role="alert" className="mt-3 text-sm text-red-600">
                  {cameraError}
                </p>
              )}
              <div className="mt-4 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={stopCamera}
                  className="rounded-full border border-slate-300 px-5 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                >
                  {t("cancelCamera")}
                </button>
                <button
                  type="button"
                  onClick={capturePhoto}
                  className="inline-flex items-center gap-2 rounded-full bg-secondary px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-secondary/90"
                >
                  <Camera className="h-4 w-4" aria-hidden="true" />
                  {t("capturePhoto")}
                </button>
              </div>
            </section>
          </div>,
          document.body,
        )}
      {preview &&
        createPortal(
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
            <section
              role="dialog"
              aria-modal="true"
              aria-labelledby="courier-document-preview-title"
              className="w-full max-w-4xl rounded-xl bg-white p-4 shadow-xl"
            >
              <div className="mb-3 flex items-center justify-between gap-4">
                <h2
                  id="courier-document-preview-title"
                  className="min-w-0 truncate text-sm font-semibold text-primary"
                >
                  {preview.name}
                </h2>
                <button
                  type="button"
                  onClick={() => setPreview(null)}
                  className="inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-sm text-slate-600 hover:bg-slate-100"
                  aria-label={t("closePreview")}
                >
                  <X className="h-4 w-4" />
                  {t("closePreview")}
                </button>
              </div>
              <iframe
                src={preview.url}
                title={preview.name}
                className="h-[75vh] w-full rounded-md border border-slate-200"
              />
            </section>
          </div>,
          document.body,
        )}
    </div>
  );
}
