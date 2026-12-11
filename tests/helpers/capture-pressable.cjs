
function textOf(element) {
  if (element == null || typeof element === 'boolean') {
    return '';
  }

  if (
    typeof element === 'string' ||
    typeof element === 'number'
  ) return String(element);

  if (Array.isArray(element)) {
    return element.map(textOf).join(' ');
  }

  return textOf(element.props?.children);
}

module.exports = function capturePressable() {

  const rn = require('react-native');
  const React = require('react');
  const Original = rn.Pressable;

  let target = Original;

  while (target && !target.render && target.type) {
    target = target.type;
  }

  let calls;

  if (typeof target?.render === 'function') {

    // Preserve the real implementation.
    const spy = jest.spyOn(target, 'render');

    calls = () => spy.mock.calls;

  } else {

    const wrapper = jest.fn(props =>
      React.createElement(Original, props)
    );

    const descriptor = Object.getOwnPropertyDescriptor(
      rn, 'Pressable'
    );

    if (descriptor?.get && descriptor.configurable) {

      jest.spyOn(rn, 'Pressable', 'get')
        .mockReturnValue(wrapper);

      calls = () => wrapper.mock.calls;

    } else {

      throw Error(
        'Cannot observe the installed Pressable implementation.'
      );
    }
  }

  return {
    get(name) {
      const match = calls()
        .map(([props]) => props)
        .filter(props =>
          props &&
          typeof props.onPress === 'function' &&
          (
            props.accessibilityLabel === name ||
            textOf(props.children)
              .replace(/\s+/g, ' ')
              .trim() === name
          )
        )
        .at(-1);

      expect(match).toBeDefined();

      return match;
    }
  };
};
