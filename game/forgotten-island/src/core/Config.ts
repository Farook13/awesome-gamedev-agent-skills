/**
 * Centralized tunable configuration for game balance and world generation.
 * Keeping every "magic number" here means balancing passes never require
 * touching gameplay logic in multiple files.
 */
export const WorldConfig = {
    islandRadius: 260,
    terrainSize: 640,
    terrainSubdivisions: 180,
    seaLevel: 0,
    maxTerrainHeight: 95,
    mountainHeight: 70,
    beachWidth: 14,
    noiseSeed: 1337,
    chunkViewDistance: 3,
};

export const SurvivalConfig = {
    maxValue: 100,
    hungerDepletionPerSecond: 100 / (60 * 14), // full bar lasts ~14 minutes
    thirstDepletionPerSecond: 100 / (60 * 10), // ~10 minutes
    energyDepletionPerSecondBase: 100 / (60 * 20),
    energyDepletionSprintMultiplier: 3.0,
    energyRegenPerSecondResting: 100 / 45,
    healthRegenPerSecondWhenFed: 100 / 90,
    starvationDamagePerSecond: 100 / 60,
    dehydrationDamagePerSecond: 100 / 40,
    coldDamagePerSecond: 100 / 50,
    fallDamageThreshold: 6, // meters before damage starts
    fallDamagePerMeter: 6,
    temperatureNeutral: 50,
    temperatureDrainColdPerSecond: 1.1,
    temperatureGainWarmPerSecond: 1.4,
    // Comfort = how settled/at-ease the survivor feels (shelter, fire, dry,
    // not filthy). Hygiene decays slowly; both feed the HUD meters and nudge
    // health regeneration, matching the reference HUD layout.
    comfortNeutral: 55,
    comfortDriftPerSecond: 2.2,
    hygieneDepletionPerSecond: 100 / (60 * 26),
    hygieneSwimGainPerSecond: 2.4,
    hygieneSprintDrainMultiplier: 2.2,
};

export const PlayerConfig = {
    walkSpeed: 2.6,
    runSpeed: 5.2,
    sprintSpeed: 7.4,
    crouchSpeed: 1.3,
    swimSpeed: 3.0,
    jumpForce: 6.8,
    gravity: -18,
    turnSpeedDeg: 540,
    eyeHeight: 1.65,
    capsuleRadius: 0.4,
    capsuleHeight: 1.8,
    interactionRange: 3.2,
    toolRange: 2.6,
};

export const CameraConfig = {
    // Over-the-shoulder framing: closer than a free orbit so the survivor fills
    // roughly a third of the frame like the reference shot.
    defaultRadius: 3.2,
    minRadius: 1.4,
    maxRadius: 12,
    targetHeight: 1.4,
    /** Starting orbit pitch (radians above the horizon; PI/2 = level). */
    startBeta: 1.42,
    /** Metres the orbit focus sits to the right of the survivor (over-shoulder framing). */
    shoulderOffset: 0.8,
    fov: 0.88,
    wheelPrecision: 40,
    lowerBetaLimitDeg: 8,
    upperBetaLimitDeg: 165,
    rotationSensitivity: 2200,
};

export const DayNightConfig = {
    dayLengthSeconds: 22 * 60, // one full in-game day = 22 real minutes
    // 18:45 = golden hour: the low, warm key light and long shadows the
    // reference screenshot is lit by.
    startHour: 18.75,
};

export const WeatherConfig = {
    changeCheckIntervalSeconds: 90,
    states: ["clear", "cloudy", "lightRain", "heavyRain", "thunderstorm", "fog"] as const,
};

export type GraphicsQuality = "low" | "medium" | "high";

export const SaveConfig = {
    storageKey: "forgotten-island-save-v1",
    // v2 added comfort/hygiene and the new objective board; old saves are ignored.
    saveVersion: 2,
    autosaveIntervalSeconds: 120,
};
