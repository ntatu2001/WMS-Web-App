import React from 'react';
import clsx from 'clsx';
import ReactSelect from 'react-select';
import styles from './Selection.module.scss';

const Select = ({ children, className = "", style, value, onChange, placeholder, valueStyle, ...props}) => {
  // Convert children options to react-select format
  const options = [];
  let defaultValue = null;
  
  // Process React children to extract options
  React.Children.forEach(children, (child) => {
    if (child && child.type === 'option') {
      const option = {
        value: child.props.value,
        label: child.props.children,
        isDisabled: child.props.disabled
      };
      
      options.push(option);
      
      // Set default value
      if (value === child.props.value) {
        defaultValue = option;
      }
    }
  });
  
  // Custom handler to make it work like native select
  const handleChange = (selectedOption) => {
    if (onChange) {
      // Simulate native select onChange event
      onChange({ target: { value: selectedOption ? selectedOption.value : '' } });
    }
  };
  
  const customStyles = {
    menuPortal: (provided) => ({
      ...provided,
      zIndex: 9999
    }),
    menu: (provided) => ({
      ...provided,
      marginTop: '4px', // Ensures dropdown appears below
      zIndex: 9999,
      backgroundColor: 'var(--color-surface)',
      border: '1px solid var(--color-border)',
    }),
    menuList: (provided) => ({
      ...provided,
      backgroundColor: 'var(--color-surface)',
    }),
    option: (provided, state) => ({
      ...provided,
      backgroundColor: state.isSelected
        ? 'var(--color-teal-dark)'
        : state.isFocused
          ? 'var(--color-accent-soft)'
          : 'var(--color-surface)',
      color: state.isSelected ? '#fff' : 'var(--color-text)',
      ':active': { backgroundColor: 'var(--color-accent-soft)' },
    }),
    singleValue: (provided) => ({
      ...provided,
      color: 'var(--color-text)',
      ...valueStyle,
    }),
    input: (provided) => ({
      ...provided,
      color: 'var(--color-text)',
    }),
    control: (provided, state) => ({
      ...provided,
      minHeight: 'var(--control-h)',
      borderRadius: '6px',
      backgroundColor: 'var(--color-surface)',
      border: state.isFocused ? '1px solid var(--color-teal)' : '1px solid var(--color-border)',
      boxShadow: state.isFocused ? '0 0 0 2px rgba(45, 212, 191, 0.25)' : 'none',
      ...(style || {}) // Apply any custom style passed as prop
    }),
    dropdownIndicator: (provided) => ({
      ...provided,
      color: 'var(--color-text-muted)'
    }),
    placeholder: (provided) => ({
      ...provided,
      color: 'var(--color-text-muted)'
    })
  };
  
  // Get placeholder from disabled option if not provided directly
  let selectPlaceholder = placeholder;
  if (!selectPlaceholder) {
    // Try to find a disabled selected option to use as placeholder
    React.Children.forEach(children, (child) => {
      if (child && child.type === 'option' && child.props.disabled && child.props.selected) {
        selectPlaceholder = child.props.children;
      }
    });
  }
  
  return (
    <ReactSelect
      className={clsx(styles.reactSelect, className)}
      styles={customStyles}
      options={options}
      value={defaultValue}
      onChange={handleChange}
      menuPlacement="bottom" // Force menu to appear below
      menuPosition="fixed" // Ensure proper positioning
      menuPortalTarget={typeof document !== 'undefined' ? document.body : null} // Render menu outside any ancestor stacking context (e.g. sticky table headers)
      isSearchable={false}
      placeholder={selectPlaceholder}
      isClearable={false}
      {...props}
    />
  );
};
  
export default Select;