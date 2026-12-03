import { CameraView, type CameraType, useCameraPermissions } from "expo-camera";
import * as MediaLibrary from "expo-media-library";
import { useRef, useState } from "react";
import { theme } from "@/constants/theme";
import { Alert, Image, Platform, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { router } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";

const photoCriteria = ["Look left", "Look right"];
const photoinstructions=["-turned left\n -turned right\n", "-turned right\n  -turned left\n "];

export default function ImagingScreen() {
  const [facing, setFacing] = useState<CameraType>("back");
  const [cameraPermission, requestCameraPermission] = useCameraPermissions();
  const [mediaPermission, requestMediaPermission] = MediaLibrary.usePermissions({
    writeOnly: true,
    granularPermissions: ["photo"],
  });
  const [cameraReady, setCameraReady] = useState(false);
  const [saving, setSaving] = useState(false);
  const [currentStep, setCurrentStep] = useState(0);
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [completed, setCompleted] = useState(false);
  const cameraRef = useRef<CameraView>(null);
  const [instructions, setInstructions] = useState(true);

  async function takePicture() {
    if (!cameraRef.current || !cameraReady || saving) {
      return;
    }

    setSaving(true);
    try {
      const photo = await cameraRef.current.takePictureAsync();
      setPhotoUri(photo.uri);
    } catch (error) {
      console.error("Failed to capture picture", error);
      Alert.alert("Could not take the picture. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  async function continueToNextCriteria() {
    if (!photoUri || saving) {
      return;
    }

    if (Platform.OS === "web") {
      Alert.alert(
        "Not supported",
        "Saving photos to the photo library is only available on iOS and Android.",
      );
      return;
    }

    setSaving(true);
    try {
      const currentPermission = mediaPermission?.granted
        ? mediaPermission
        : await requestMediaPermission();

      if (!currentPermission.granted) {
        Alert.alert(
          "Permission needed",
          "Allow photo access to save pictures to your library.",
        );
        return;
      }

      await MediaLibrary.Asset.create(photoUri);
      setPhotoUri(null);

      if (currentStep === photoCriteria.length - 1) {
        setCompleted(true);
      } else {
        setCurrentStep((step) => step + 1);
        setInstructions(true);
      }
    } catch (error) {
      console.error("Failed to save photo", error);
      Alert.alert(
        "Unable to save photo. You can try again or retake it.",
      );
    } finally {
      setSaving(false);
    }
  }

  if (!cameraPermission) {
    return <View style={styles.container} />;
  }

  if (!cameraPermission.granted) {
    return (
      <View style={styles.centeredContainer}>
        <Text style={styles.message}>
          We need your permission to use the camera.
        </Text>
        <TouchableOpacity
          style={styles.button}
          onPress={requestCameraPermission}
          accessibilityRole="button"
        >
          <Text style={styles.buttonText}>Grant camera permission</Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (completed) {
    return (
      <View style={styles.centeredContainer}>
        <Text style={styles.title}>Picture taking complete</Text>
        <Text style={styles.message}>
          All photos saved to your photos app.{'\n'}You can share them with specialists via the share tab.
        </Text>
        <TouchableOpacity
          style={[styles.button, styles.homeButton]}
          onPress={() => router.replace("/(tabs)/home")}
        >
          <Text style={styles.buttonText}>Home</Text>
        </TouchableOpacity>
      </View>
    );
  }
  
  if (instructions) {
    return (
      <View style={styles.centeredContainer}>
        <Text style={styles.stepCount}>
          Photo {currentStep + 1} of {photoCriteria.length}
        </Text>
        <Text style={styles.title}>{photoCriteria[currentStep]}</Text>
        <Text style={styles.message}>{photoinstructions[currentStep]}</Text>
        <TouchableOpacity
          style={styles.button}
          onPress={() => setInstructions(false)}
          accessibilityRole="button"
        >
          <Text style={styles.buttonText}>Open Camera</Text>
        </TouchableOpacity>
      </View>
    );
  }

  function toggleCameraFacing() {
    setFacing((current) => (current === "back" ? "front" : "back"));
  }

  return (
    <View style={styles.container}>
      {photoUri ? (
        <Image source={{ uri: photoUri }} style={styles.camera} />
      ) : (
        <CameraView
          ref={cameraRef}
          style={styles.camera}
          facing={facing}
          mirror={facing === "front"}
          onCameraReady={() => setCameraReady(true)}
        />
      )}
      <SafeAreaView
        edges={["bottom"]}
        style={styles.controlsOverlay}
        pointerEvents="box-none"
      >
        <View style={styles.controls}>
        {photoUri ? (
          <>
            <TouchableOpacity
              style={styles.button}
              onPress={() => setPhotoUri(null)}
              disabled={saving}
              accessibilityRole="button"
            >
              <Text style={styles.buttonText}>Retake</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.button, saving && styles.disabledButton]}
              onPress={continueToNextCriteria}
              disabled={saving}
              accessibilityRole="button"
            >
              <Text style={styles.buttonText}>Next</Text>
            </TouchableOpacity>
          </>
        ) : (
          <>
            <TouchableOpacity
              style={styles.button}
              onPress={toggleCameraFacing}
              accessibilityRole="button"
            >
              <Text style={styles.buttonText}>Flip Camera</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[
                styles.button,
                (!cameraReady || saving) && styles.disabledButton,
              ]}
              onPress={takePicture}
              disabled={!cameraReady || saving}
              accessibilityRole="button"
            >
              <Text style={styles.buttonText}>
                {saving ? "Saving..." : "Take Picture"}
              </Text>
            </TouchableOpacity>
          </>
        )}
        </View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  centeredContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    backgroundColor: theme.colors.background,
  },
  title: {
    ...theme.typography.heading,
    marginBottom: 12,
    textAlign: "center",
    fontSize: 30,
  },
  message: {
    ...theme.typography.body,
    marginBottom: 16,
    textAlign: "center",
  },
  camera: {
    flex: 1,
  },
  stepCount: {
    ...theme.typography.heading,
    color: theme.colors.primaryText,
    fontSize: 30,
  },
  controls: {
    flexDirection: "row",
    justifyContent: "space-around",
    gap: 12,
    paddingHorizontal: 20,
    paddingBottom: 20,
  },
  button: {
    alignItems: "center",
    paddingHorizontal: 24,
    paddingVertical: 15,
    borderRadius: theme.borderRadius.full,
    backgroundColor: theme.colors.darkBlue,
  },
  controlsOverlay: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    justifyContent: "flex-end",
  },
  disabledButton: {
    opacity: 0.5,
  },
  buttonText: {
    ...theme.typography.button,
  },
  homeButton: {
    backgroundColor: theme.colors.darkBlue,
    width: "100%",
  },
});
