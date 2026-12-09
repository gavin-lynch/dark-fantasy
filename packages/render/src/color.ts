// The hardware's colour model: plain 0..1 display values, no sRGB
// conversion anywhere. Every render module that names a colour imports
// this first, so the switch is set before any colour is parsed.
import * as THREE from "three";

THREE.ColorManagement.enabled = false;
