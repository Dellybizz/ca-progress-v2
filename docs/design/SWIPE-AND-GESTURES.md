# Swipe and gestures · 4.05

Use the shared SwipeCarousel for sequential horizontal collections. Use SwipeViewport and useSwipeCarousel when a surface needs custom placement of its controls, as in the welcome tour. Embla 8.6.0 supplies pointer tracking, direction detection, snap positions and click suppression. Keep labeled previous and next buttons available and expose the current position. Inactive slides are inert. There is no automatic rotation.

Vertical scrolling and browser pinch zoom remain available in the swipe viewport. Embla honors the operating system and CA Progress reduced-motion preferences. Keep swipe scoped to the collection. Document navigation, viewer pan and zoom, native scrolling, and reorderable lists retain their existing owners.

Motion supplies the welcome book's direct manipulation through its drag and cancellation lifecycle. The same action remains available through a native button. The existing feature tour's provider and offline flows are preserved.

The production preview is available under Layouts in /design-system-test. Storybook exercises keyboard navigation, boundary states, a horizontal touch swipe, and vertical touch pass-through through the production carousel.

## References

- [Embla Carousel 8.6.0 source and MIT license](https://github.com/davidjerleke/embla-carousel/tree/v8.6.0)
- [Motion source and MIT license](https://github.com/motiondivision/motion)
- [WAI-ARIA carousel pattern](https://www.w3.org/WAI/ARIA/apg/patterns/carousel/)
