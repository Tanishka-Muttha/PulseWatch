import { Modal } from './Modal';

// Renders a reusable confirmation dialog for destructive actions like deleting a service.
// Disables confirm button while submission is in flight to prevent duplicate requests.
export function ConfirmDialog({
  isOpen,
  title,
  message,
  confirmLabel = 'Confirm',
  isSubmitting = false,
  onConfirm,
  onCancel
}) {
  return (
    <Modal isOpen={isOpen} title={title} onClose={onCancel}>
      <p style={{ margin: '0 0 12px', color: 'var(--text-secondary)' }}>{message}</p>
      <div className="modal-footer">
        <button type="button" className="btn" onClick={onCancel} disabled={isSubmitting}>
          Cancel
        </button>
        <button
          type="button"
          className="btn btn-danger"
          onClick={onConfirm}
          disabled={isSubmitting}
        >
          {isSubmitting ? 'Processing...' : confirmLabel}
        </button>
      </div>
    </Modal>
  );
}
