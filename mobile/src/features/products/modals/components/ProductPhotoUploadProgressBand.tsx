import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';

/**
 * Diagonal shimmer beam sweeping across a product photo card while uploading/processing.
 */
export const ProductPhotoUploadProgressBand: React.FC<{ onImage?: boolean; dark?: boolean }> = ({
  onImage = false,
  dark = false,
}) => {
  const progress = useRef(new Animated.Value(0)).current;
  const [cardWidth, setCardWidth] = useState(180);

  useEffect(() => {
    progress.setValue(0);
    const animation = Animated.loop(
      Animated.timing(progress, {
        toValue: 1,
        duration: 1150,
        easing: Easing.inOut(Easing.ease),
        useNativeDriver: true,
      })
    );
    animation.start();
    return () => animation.stop();
  }, [progress]);

  const effectiveWidth = Math.max(cardWidth, 120);
  const beamWidth = Math.max(effectiveWidth * 0.48, 60);
  const translateX = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [-beamWidth * 1.45, effectiveWidth + beamWidth * 0.45],
  });

  return (
    <View
      pointerEvents="none"
      testID="product-photo-upload-beam-container"
      onLayout={(event) => {
        const nextWidth = event.nativeEvent.layout.width;
        if (nextWidth > 0) setCardWidth(nextWidth);
      }}
      style={styles.container}
    >
      <Animated.View
        testID="product-photo-upload-beam"
        style={[
          styles.beamOuter,
          onImage ? styles.beamOuterOnImage : dark ? styles.beamOuterDark : styles.beamOuterLight,
          { width: beamWidth, transform: [{ translateX }, { rotate: '16deg' }] },
        ]}
      >
        <View
          style={[
            styles.beamCore,
            onImage ? styles.beamCoreOnImage : dark ? styles.beamCoreDark : styles.beamCoreLight,
          ]}
        />
      </Animated.View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    overflow: 'hidden',
  },
  beamOuter: {
    position: 'absolute',
    top: '-25%',
    bottom: '-25%',
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  beamCore: {
    width: '44%',
    height: '100%',
  },
  beamOuterLight: { backgroundColor: 'rgba(255, 255, 255, 0.32)' },
  beamCoreLight: { backgroundColor: 'rgba(255, 255, 255, 0.68)' },
  beamOuterDark: { backgroundColor: 'rgba(255, 255, 255, 0.1)' },
  beamCoreDark: { backgroundColor: 'rgba(255, 255, 255, 0.22)' },
  beamOuterOnImage: { backgroundColor: 'rgba(255, 255, 255, 0.18)' },
  beamCoreOnImage: { backgroundColor: 'rgba(255, 255, 255, 0.44)' },
});
