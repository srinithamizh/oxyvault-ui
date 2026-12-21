import { useTranslation } from "react-i18next";
import Button from "@/components/Button/Button";
import Modal from "@/components/Modal/Modal";

export interface LogoutDialogProps {
  onCancel: () => void;
  onConfirm: () => void;
}

export default function LogoutDialog({ onCancel, onConfirm }: LogoutDialogProps) {
  const { t } = useTranslation();

  return (
    <Modal title={t("logoutDialog.title")} description={t("logoutDialog.description")} onClose={onCancel}>
      <div className="modal-actions mt-5">
        <Button variant="secondary" onClick={onCancel}>
          {t("common.cancel")}
        </Button>
        <Button variant="danger" onClick={onConfirm}>
          {t("logoutDialog.confirm")}
        </Button>
      </div>
    </Modal>
  );
}
