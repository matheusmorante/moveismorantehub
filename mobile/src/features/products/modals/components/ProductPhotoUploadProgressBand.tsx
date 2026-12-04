import React, { useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';

export const ProductPhotoUploadProgressBand: React.FC<{ onImage?: boolean }> = ({
  onImage = false,
}) => {
  const progress = useRef(new Animated.Value(0)).current;
  const [trackWidth, setTrackWidth] = useState(0);

  useEffect(() => {
    if (trackWidth <= 0) return;
    const animation = Animated.loop(
      Animated.timing(progress, { toValue: 1, duration: 1150, useNativeDriver: true })
    );
    animation.start();
    return () => animation.stop();
  }, [progress, trackWidth]);

  const bandWidth = trackWidth * 0.38;
  const translateX = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [-bandWidth, trackWidth],
  });

  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel="Enviando foto"
      onLayout={(event) => setTrackWidth(event.nativeEvent.layout.width)}
      style={[styles.track, onImage && styles.trackOnImage]}
    >
      {trackWidth > 0 && (
        <Animated.View
          style={[
            styles.band,
            onImage && styles.bandOnImage,
            { width: bandWidth, transform: [{ translateX }] },
          ]}
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  track: {
    width: '100%',
    height: 6,
    borderRadius: 999,
    overflow: 'hidden',
    backgroundColor: '#ddd6fe',
  },
  trackOnImage: { backgroundColor: 'rgba(255, 255, 255, 0.32)' },
  band: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    borderRadius: 999,
    backgroundColor: '#7c3aed',
  },
  bandOnImage: { backgroundColor: '#ffffff' },
});
