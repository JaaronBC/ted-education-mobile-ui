import { CameraView, type CameraType, useCameraPermissions } from "expo-camera";
import * as MediaLibrary from "expo-media-library";
import { useRef, useState } from "react";
import { theme } from "@/constants/theme";
import { Alert, Image, Platform, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { router } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import AppIcon from "@/components/ui/app-icon";

const photoCriteria = ["Upgaze", "Right Gaze", "Left Gaze", "Down Gaze", "Straight Ahead", "Worm's Eye View"];
const photoGuides = [
  require("../../../assets/images/photoguide1.png"),
  require("../../../assets/images/photoguide2.png"),
  require("../../../assets/images/photoguide3.png"),
  require("../../../assets/images/photoguide4.png"),
  require("../../../assets/images/photoguide5.png"),
  require("../../../assets/images/photoguide6.png"),
];
const photographyTips = [
  "Use a smartphone with good lighting.",
  "Keep your head facing forward and hold the camera at eye level (1-2 feet away).",
  "Move only your eyes, not your head.",
];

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
  const [overview, setOverview] = useState(true);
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

  if (overview) {
    return (
      <View style={styles.centeredContainer}>
        <Text style={styles.title}>Before Taking Photos:</Text>
        {photographyTips.map((tip) => (
          <View key={tip} style={styles.row}>
            <Text style={styles.bullet}>•</Text>
            <Text style={styles.tiptext}>{tip}</Text>
          </View>
        ))}
        <TouchableOpacity
          style={[styles.button, styles.startButton]}
          onPress={() => setOverview(false)}
          accessibilityRole="button"
        >
          <Text style={styles.buttonText}>Continue</Text>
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
        <Image
          source={photoGuides[currentStep]}
          style={styles.guideImage}
          resizeMode="contain"
          accessibilityLabel={`${photoCriteria[currentStep]} photography guide`}
        />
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
      <View style={styles.controlsOverlay} pointerEvents="box-none">
        <SafeAreaView edges={["bottom"]} style={styles.bottomPanel}>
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
                style={styles.photoIcons}
                onPress={toggleCameraFacing}
                accessibilityRole="button"
                accessibilityLabel="Flip camera"
              >
                <AppIcon icon="Flip" size={35} color={theme.colors.background} strokeWidth={2} />
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.photoIcons,
                  (!cameraReady || saving) && styles.disabledButton,
                ]}
                onPress={takePicture}
                disabled={!cameraReady || saving}
                accessibilityRole="button"
                accessibilityLabel={saving ? "Saving picture" : "Take picture"}
              >
                <AppIcon icon="Snap" size={35} color={theme.colors.background} strokeWidth={2} />
              </TouchableOpacity>

            </>
          )}
          </View>
        </SafeAreaView>
      </View>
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
  guideImage: {
    width: "100%",
    height: 230,
    marginVertical: 12,
  },
  row: {
    width: "100%",
    flexDirection: "row",
    alignItems: "flex-start",
    marginBottom: 12,
  },
  bullet: {
    ...theme.typography.heading,
    marginRight: 8,
    lineHeight: 24,
  },
  tiptext: {
    ...theme.typography.body,
    flex: 1,
  },
  startButton: {
    width: "100%",
    marginTop: 16,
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
    backgroundColor: theme.colors.primaryBlue,
  },
  photoIcons: {
    width: 75,
    height: 75,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: theme.borderRadius.full,
    backgroundColor: theme.colors.primaryBlue,
  },
  controlsOverlay: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    justifyContent: "flex-end",
  },
  bottomPanel: {
    backgroundColor: theme.colors.darkBlue,
    paddingTop: 16,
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
