import React, { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { updateCropSelection } from './utils/profileCrop.js';

const INITIAL_CROP = { x: 0.02, y: 0.02, width: 0.96, height: 0.96 };
const RESIZE_HANDLES = [
  { direction: 'nw', label: 'top left' },
  { direction: 'ne', label: 'top right' },
  { direction: 'sw', label: 'bottom left' },
  { direction: 'se', label: 'bottom right' }
];

export default function ProfilePhotoCropModal({ file, profileType, onCancel, onScan }) {
  const [previewUrl, setPreviewUrl] = useState('');
  const [imageLoaded, setImageLoaded] = useState(false);
  const [imageError, setImageError] = useState('');
  const [crop, setCrop] = useState(INITIAL_CROP);
  const stageRef = useRef(null);
  const dragRef = useRef(null);

  useEffect(() => {
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    setImageLoaded(false);
    setImageError('');
    setCrop(INITIAL_CROP);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const beginDrag = (event, mode) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    const stage = stageRef.current;
    if (!stage) return;
    event.preventDefault();
    event.stopPropagation();
    dragRef.current = {
      pointerId: event.pointerId,
      mode,
      startX: event.clientX,
      startY: event.clientY,
      crop
    };
    stage.setPointerCapture(event.pointerId);
  };

  const moveCrop = (event) => {
    const drag = dragRef.current;
    const stage = stageRef.current;
    if (!drag || !stage || drag.pointerId !== event.pointerId) return;
    const bounds = stage.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;
    setCrop(updateCropSelection(
      drag.crop,
      drag.mode,
      (event.clientX - drag.startX) / bounds.width,
      (event.clientY - drag.startY) / bounds.height
    ));
  };

  const endDrag = (event) => {
    if (dragRef.current?.pointerId !== event.pointerId) return;
    dragRef.current = null;
    if (stageRef.current?.hasPointerCapture(event.pointerId)) {
      stageRef.current.releasePointerCapture(event.pointerId);
    }
  };

  const resizeByKeyboard = (event, direction) => {
    const directions = {
      ArrowLeft: direction.includes('w') ? -0.02 : direction.includes('e') ? 0.02 : 0,
      ArrowRight: direction.includes('w') ? 0.02 : direction.includes('e') ? -0.02 : 0,
      ArrowUp: direction.includes('n') ? -0.02 : direction.includes('s') ? 0.02 : 0,
      ArrowDown: direction.includes('n') ? 0.02 : direction.includes('s') ? -0.02 : 0
    };
    const delta = directions[event.key];
    if (delta === undefined) return;
    event.preventDefault();
    setCrop(current => updateCropSelection(
      current,
      direction,
      event.key === 'ArrowLeft' || event.key === 'ArrowRight' ? delta : 0,
      event.key === 'ArrowUp' || event.key === 'ArrowDown' ? delta : 0
    ));
  };

  const title = profileType === 'battery' ? 'Crop battery label photo' : 'Crop charger label photo';
  const cropStyle = {
    left: `${crop.x * 100}%`,
    top: `${crop.y * 100}%`,
    width: `${crop.width * 100}%`,
    height: `${crop.height * 100}%`
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/95 p-3 backdrop-blur-xl sm:p-5">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="profile-photo-crop-title"
        aria-describedby="profile-photo-crop-help"
        onKeyDown={event => {
          if (event.key === 'Escape') {
            event.stopPropagation();
            onCancel();
          }
        }}
        tabIndex={-1}
        className="max-h-[94vh] w-full max-w-3xl overflow-y-auto rounded-3xl border border-slate-700 bg-slate-900 p-4 shadow-2xl sm:p-6"
      >
        <div className="mb-4 flex items-start justify-between gap-4">
          <div>
            <h2 id="profile-photo-crop-title" className="text-lg font-bold text-slate-100">{title}</h2>
            <p id="profile-photo-crop-help" className="mt-1 text-sm text-slate-300">
              Drag the crop area to move it; drag a corner to trim the photo around the label.
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            autoFocus
            aria-label="Cancel photo crop"
            className="flex min-h-12 min-w-12 shrink-0 items-center justify-center rounded-xl border border-slate-700 bg-slate-800 text-slate-200"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex min-h-40 items-center justify-center rounded-2xl bg-slate-950 p-2 sm:p-4">
          {previewUrl && (
            <div
              ref={stageRef}
              onPointerMove={moveCrop}
              onPointerUp={endDrag}
              onPointerCancel={endDrag}
              className="relative mx-auto w-fit max-w-full select-none"
              style={{ touchAction: 'none' }}
            >
              <img
                src={previewUrl}
                alt="Selected photo preview"
                draggable="false"
                onLoad={() => setImageLoaded(true)}
                onError={() => setImageError('Could not preview this photo. Choose another image and try again.')}
                className="block max-h-[52vh] max-w-full rounded-lg object-contain"
              />
              {imageLoaded && (
                <>
                  <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 bg-slate-950/65" style={{ height: `${crop.y * 100}%` }} />
                  <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 bg-slate-950/65" style={{ height: `${(1 - crop.y - crop.height) * 100}%` }} />
                  <div aria-hidden="true" className="pointer-events-none absolute bg-slate-950/65" style={{ left: 0, top: `${crop.y * 100}%`, width: `${crop.x * 100}%`, height: `${crop.height * 100}%` }} />
                  <div aria-hidden="true" className="pointer-events-none absolute bg-slate-950/65" style={{ right: 0, top: `${crop.y * 100}%`, width: `${(1 - crop.x - crop.width) * 100}%`, height: `${crop.height * 100}%` }} />
                  <div
                    className="absolute z-10 border-2 border-cyan-300"
                    style={{ ...cropStyle, touchAction: 'none' }}
                    onPointerDown={event => beginDrag(event, 'move')}
                  >
                    {RESIZE_HANDLES.map(({ direction, label }) => (
                      <button
                        key={direction}
                        type="button"
                        aria-label={`Resize crop ${label}`}
                        onPointerDown={event => beginDrag(event, direction)}
                        onClick={event => event.preventDefault()}
                        onKeyDown={event => resizeByKeyboard(event, direction)}
                        className={`absolute h-10 w-10 rounded-full border-2 border-cyan-100 bg-cyan-500/90 shadow-lg touch-none ${
                          direction.includes('n') ? '-top-5' : '-bottom-5'
                        } ${direction.includes('w') ? '-left-5' : '-right-5'}`}
                        style={{ touchAction: 'none' }}
                      />
                    ))}
                  </div>
                </>
              )}
            </div>
          )}
          {imageError && <p role="alert" className="text-sm text-red-300">{imageError}</p>}
          {!imageLoaded && !imageError && <p className="text-sm text-slate-400">Loading photo preview…</p>}
        </div>

        <p className="mt-3 text-xs text-slate-400">
          Only the selected area is sent to offline OCR. You can also scan the full photo.
        </p>
        <div className="mt-5 flex flex-wrap justify-end gap-3 border-t border-slate-800 pt-4">
          <button
            type="button"
            onClick={() => onScan({ x: 0, y: 0, width: 1, height: 1 })}
            disabled={!imageLoaded}
            className="min-h-12 rounded-xl border border-slate-700 bg-slate-800 px-4 py-2 text-sm font-semibold text-slate-200 disabled:opacity-50"
          >
            Scan full photo
          </button>
          <button
            type="button"
            onClick={onCancel}
            className="min-h-12 rounded-xl border border-slate-700 bg-slate-800 px-4 py-2 text-sm font-semibold text-slate-200"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => onScan(crop)}
            disabled={!imageLoaded || Boolean(imageError)}
            className="min-h-12 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 px-5 py-2 text-sm font-bold text-white disabled:opacity-50"
          >
            Crop &amp; scan
          </button>
        </div>
      </section>
    </div>
  );
}
