import { useState } from "react";
import * as DocumentPicker from "expo-document-picker";
import { StyleSheet, Text, View } from "react-native";
import AppButton from "@/components/ui/app-button";
import { theme } from "@/constants/theme";
import { useLanguage as useLocale10 } from "@/i18n/LanguageContext";
import {
  isLabsUploadDemoEnabled,
  type LabUploadResponse,
  uploadLabPdf,
} from "@/features/health/api/apiLabs";

type LabPdfUploadProps = {
  disabled?: boolean;
  getToken?: () => Promise<string | null>;
  onUploadSuccess: (response: LabUploadResponse) => void;
};

export default function LabPdfUpload({
  disabled = false,
  getToken,
  onUploadSuccess,
}: LabPdfUploadProps) {
  const { t } = useLocale10();
  const [uploading, setUploading] = useState(false);
  const [status, setStatus] = useState<string>("");
  const [errorMessage, setErrorMessage] = useState<string>("");
  const [abortController, setAbortController] =
    useState<AbortController | null>(null);

  const demoEnabled = isLabsUploadDemoEnabled();
  const interactionDisabled = disabled || uploading || !demoEnabled;

  async function pickAndUploadPdf() {
    if (interactionDisabled) {
      return;
    }

    setErrorMessage("");
    setStatus("");

    const selection = await DocumentPicker.getDocumentAsync({
      type: "application/pdf",
      copyToCacheDirectory: true,
      multiple: false,
    });

    if (selection.canceled) {
      setStatus(t("PDF selection canceled."));
      return;
    }

    const pdf = selection.assets[0];

    if (!pdf) {
      setErrorMessage(t("No PDF selected."));
      return;
    }

    const token = getToken ? await getToken() : null;

    const controller = new AbortController();
    setAbortController(controller);
    setUploading(true);
    setStatus(t("Uploading PDF for extraction..."));

    try {
      const response = await uploadLabPdf(pdf, token, controller.signal);
      setStatus(response.message);
      onUploadSuccess(response);
    } catch (error) {
      if (controller.signal.aborted) {
        setStatus(t("Upload canceled."));
      } else {
        setErrorMessage(
          error instanceof Error
            ? error.message
            : t("Lab PDF upload failed."),
        );
      }
    } finally {
      setUploading(false);
      setAbortController(null);
    }
  }

  function cancelUpload() {
    abortController?.abort();
  }

  return (
    <View style={styles.container}>
      <Text style={styles.warning}>
        {t(
          "Demo only: upload synthetic laboratory reports. Do not upload real patient documents.",
        )}
      </Text>

      {!demoEnabled && (
        <Text style={styles.message}>
          {t(
            "Medical document upload is unavailable in this development version. Do not select or upload real patient documents.",
          )}
        </Text>
      )}

      <View style={styles.actions}>
        <AppButton
          title={uploading ? t("Processing PDF...") : t("Upload Lab Report")}
          disabled={interactionDisabled}
          onPress={pickAndUploadPdf}
        />
        {uploading && (
          <AppButton
            title={t("Cancel")}
            variant="secondary"
            onPress={cancelUpload}
          />
        )}
      </View>

      {status.length > 0 && <Text style={styles.message}>{status}</Text>}
      {errorMessage.length > 0 && (
        <Text style={styles.error}>{errorMessage}</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: theme.colors.border,
    gap: theme.spacing.sm,
  },
  actions: {
    gap: theme.spacing.xs,
  },
  warning: {
    color: theme.colors.warning,
    fontSize: 14,
    lineHeight: 21,
  },
  message: {
    color: theme.colors.secondaryText,
    fontSize: 14,
    lineHeight: 21,
  },
  error: {
    color: theme.colors.warning,
    fontSize: 14,
    lineHeight: 21,
  },
});
