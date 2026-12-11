import { useEffect, useRef, useState } from "react";
import * as DocumentPicker from "expo-document-picker";
import { File, Paths } from "expo-file-system";
import { sessionGeneration, subscribeSessionInvalidation } from "@/services/sessionTokens";
import { StyleSheet, View } from "react-native";
import { AppText as Text } from "@/components/ui/AppText";
import AppButton from "@/components/ui/app-button";
import { theme } from "@/constants/theme";
import { useLanguage as useLocale10 } from "@/i18n/LanguageContext";
import {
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
  const task = useRef<AbortController | null>(null);
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    const unsubscribe = subscribeSessionInvalidation(() => task.current?.abort());
    return () => { mounted.current = false; task.current?.abort(); unsubscribe(); };
  }, []);
  const interactionDisabled = disabled || uploading;

  async function pickAndUploadPdf() {
    if (interactionDisabled || task.current) return;
    if (!getToken) { setErrorMessage(t("Sign in to upload a test PDF.")); return; }
    const epoch = sessionGeneration();
    const controller = new AbortController();
    task.current = controller;
    const current = () => mounted.current && epoch === sessionGeneration();
    let pdf: DocumentPicker.DocumentPickerAsset | undefined;
    setErrorMessage(""); setStatus(""); setUploading(true);
    try {
      const selection = await DocumentPicker.getDocumentAsync({ type: "application/pdf", copyToCacheDirectory: true, multiple: false });
      if (!selection.canceled) pdf = selection.assets[0];
      if (!current() || controller.signal.aborted) return;
      if (selection.canceled) { setStatus(t("PDF selection canceled.")); return; }
      if (!pdf) { setErrorMessage(t("No PDF selected.")); return; }
      if (typeof pdf.size === "number" && pdf.size > 10 * 1024 * 1024) throw new Error("PDF exceeds the 10 MB limit.");
      const token = await getToken();
      if (!current() || controller.signal.aborted) return;
      if (!token) throw new Error("Sign in to upload a test PDF.");
      setStatus(t("Uploading PDF for extraction..."));
      const response = await uploadLabPdf(pdf, token, controller.signal);
      if (!current() || controller.signal.aborted) return;
      setStatus(response.message); onUploadSuccess(response);
    } catch (error) {
      if (current() && !controller.signal.aborted) setErrorMessage(error instanceof Error ? error.message : t("Lab PDF upload failed."));
    } finally {
      // Only remove the picker-created native cache copy, not the original document.
      try {
        if (pdf && Paths?.cache?.uri && pdf.uri.startsWith(Paths.cache.uri.replace(/\/?$/, "/"))) {
          const file = new File(pdf.uri); if (file.exists) file.delete();
        }
      } catch { if (current()) setErrorMessage(t("A temporary PDF copy could not be removed. Clear the app cache after testing.")); }
      // Only this task owns the ref until settlement; cancel/invalidation only abort.
      task.current = null;
      if (current()) {
        if (controller.signal.aborted) setStatus(t("Upload canceled."));
        setUploading(false);
      }
    }
  }

  function cancelUpload() { task.current?.abort(); }

  return (
    <View style={styles.container}>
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
