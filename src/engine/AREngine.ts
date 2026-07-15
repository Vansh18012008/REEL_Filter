import {
  HandLandmarker,
  FaceLandmarker,
  ImageSegmenter,
  FilesetResolver,
  type HandLandmarkerResult,
  type FaceLandmarkerResult,
  type ImageSegmenterResult,
} from "@mediapipe/tasks-vision";

export interface ARResults {
  hands: HandLandmarkerResult | null;
  face: FaceLandmarkerResult | null;
  segmentation: ImageSegmenterResult | null;
}

export class AREngine {
  private handLandmarker: HandLandmarker | null = null;
  private faceLandmarker: FaceLandmarker | null = null;
  private segmenter: ImageSegmenter | null = null;
  private isInitialized: boolean = false;

  public async initialize() {
    if (this.isInitialized) return;

    console.log("[AREngine] Loading wasm...");
    const vision = await FilesetResolver.forVisionTasks(
      "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm"
    );

    console.log("[AREngine] Loading Models in parallel...");
    
    // Attempt to load all 3 models. If any fail (due to mobile constraints), 
    // it won't crash the others. We use CPU for all to minimize WebGL crashes.
    const [hand, face, seg] = await Promise.allSettled([
      HandLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task",
          delegate: "CPU",
        },
        runningMode: "VIDEO",
        numHands: 2,
        minHandDetectionConfidence: 0.5,
        minHandPresenceConfidence: 0.5,
        minTrackingConfidence: 0.5,
      }),
      FaceLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task",
          delegate: "CPU",
        },
        runningMode: "VIDEO",
        outputFaceBlendshapes: false,
        outputFacialTransformationMatrixes: false,
        numFaces: 1,
      }),
      ImageSegmenter.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: "https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite",
          delegate: "CPU", // Explicit CPU to avoid WebGL context limits on mobile
        },
        runningMode: "VIDEO",
        outputCategoryMask: true,
        outputConfidenceMasks: false,
      })
    ]);

    if (hand.status === 'fulfilled') {
      this.handLandmarker = hand.value;
      console.log("[AREngine] HandLandmarker ready ✓");
    } else {
      console.error("[AREngine] HandLandmarker failed:", hand.reason);
    }

    if (face.status === 'fulfilled') {
      this.faceLandmarker = face.value;
      console.log("[AREngine] FaceLandmarker ready ✓");
    } else {
      console.error("[AREngine] FaceLandmarker failed:", face.reason);
    }

    if (seg.status === 'fulfilled') {
      this.segmenter = seg.value;
      console.log("[AREngine] ImageSegmenter ready ✓");
    } else {
      console.error("[AREngine] ImageSegmenter failed:", seg.reason);
    }

    this.isInitialized = true;
  }

  public detect(video: HTMLVideoElement, timestamp: number): ARResults {
    if (!this.isInitialized) {
      return { hands: null, face: null, segmentation: null };
    }
    if (video.videoWidth === 0 || video.videoHeight === 0) {
      return { hands: null, face: null, segmentation: null };
    }
    
    let hands = null;
    let face = null;
    let segmentation = null;

    try {
      if (this.handLandmarker) hands = this.handLandmarker.detectForVideo(video, timestamp);
    } catch (e) {
      console.warn("[AREngine] Hand detection error:", e);
    }

    try {
      if (this.faceLandmarker) face = this.faceLandmarker.detectForVideo(video, timestamp);
    } catch (e) {
      console.warn("[AREngine] Face detection error:", e);
    }

    try {
      if (this.segmenter) {
        // ImageSegmenter uses a callback for VIDEO mode in JS
        this.segmenter.segmentForVideo(video, timestamp, (result) => {
          segmentation = result;
        });
      }
    } catch (e) {
      console.warn("[AREngine] Segmentation error:", e);
    }

    return { hands, face, segmentation };
  }

  public get ready() {
    return this.isInitialized;
  }
}
