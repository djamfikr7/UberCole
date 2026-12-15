# Uber Clone Design System

## Color Palette

```dart
// Primary Colors
const primaryBlue = Color(0xFF000000); // Uber Black
const primaryLightBlue = Color(0xFF000000); // Uber Dark Grey
const accentGreen = Color(0xFF000000); // Uber Green

// Secondary Colors
const secondaryGrey = Color(0xFF666666);
const lightGrey = Color(0xFFE5E5E5);
const backgroundGrey = Color(0xFFF5F5F5);

// Status Colors
const successGreen = Color(0xFF00B874);
const warningOrange = Color(0xFFFF6B00);
const errorRed = Color(0xFFFF0000);

// Text Colors
const textPrimary = Color(0xFF000000);
const textSecondary = Color(0xFF666666);
const textWhite = Color(0xFFFFFFFF);
```

## Typography

```dart
// Font Families
const primaryFont = 'Inter';
const secondaryFont = 'Roboto';

// Font Sizes
const displayLarge = 32.0;
const displayMedium = 28.0;
const displaySmall = 24.0;
const headlineLarge = 22.0;
const headlineMedium = 20.0;
const headlineSmall = 18.0;
const bodyLarge = 16.0;
const bodyMedium = 14.0;
const bodySmall = 12.0;
const labelLarge = 14.0;
const labelMedium = 12.0;
const labelSmall = 10.0;

// Font Weights
const FontWeight light = FontWeight.w300;
const FontWeight regular = FontWeight.w400;
const FontWeight medium = FontWeight.w500;
const FontWeight semiBold = FontWeight.w600;
const FontWeight bold = FontWeight.w700;
const FontWeight extraBold = FontWeight.w800;
```

## Spacing System

```dart
// Spacing (8px base)
const spaceXXS = 4.0;
const spaceXS = 8.0;
const spaceS = 16.0;
const spaceM = 24.0;
const spaceL = 32.0;
const spaceXL = 40.0;
const spaceXXL = 48.0;
const spaceXXXL = 56.0;
```

## Button Styles

### Primary Button
```dart
ElevatedButton.styleFrom(
  backgroundColor: primaryBlue,
  foregroundColor: textWhite,
  padding: EdgeInsets.symmetric(vertical: spaceS, horizontal: spaceL),
  shape: RoundedRectangleBorder(
    borderRadius: BorderRadius.circular(8.0),
  ),
  textStyle: TextStyle(
    fontSize: bodyLarge,
    fontWeight: semiBold,
  ),
)
```

### Secondary Button
```dart
OutlinedButton.styleFrom(
  foregroundColor: primaryBlue,
  side: BorderSide(color: primaryBlue),
  padding: EdgeInsets.symmetric(vertical: spaceS, horizontal: spaceL),
  shape: RoundedRectangleBorder(
    borderRadius: BorderRadius.circular(8.0),
  ),
  textStyle: TextStyle(
    fontSize: bodyLarge,
    fontWeight: semiBold,
  ),
)
```

### Text Button
```dart
TextButton.styleFrom(
  foregroundColor: primaryBlue,
  padding: EdgeInsets.symmetric(vertical: spaceXS, horizontal: spaceS),
  textStyle: TextStyle(
    fontSize: bodyMedium,
    fontWeight: medium,
  ),
)
```

## Card Styles

### Standard Card
```dart
Card(
  elevation: 2.0,
  shape: RoundedRectangleBorder(
    borderRadius: BorderRadius.circular(12.0),
  ),
  child: Padding(
    padding: EdgeInsets.all(spaceS),
    child: // Content
  ),
)
```

### Elevated Card
```dart
Card(
  elevation: 4.0,
  shape: RoundedRectangleBorder(
    borderRadius: BorderRadius.circular(12.0),
  ),
  child: Padding(
    padding: EdgeInsets.all(spaceM),
    child: // Content
  ),
)
```

## Input Fields

### Text Field
```dart
TextField(
  decoration: InputDecoration(
    labelText: 'Label',
    border: OutlineInputBorder(
      borderRadius: BorderRadius.circular(8.0),
      borderSide: BorderSide(color: lightGrey),
    ),
    enabledBorder: OutlineInputBorder(
      borderRadius: BorderRadius.circular(8.0),
      borderSide: BorderSide(color: lightGrey),
    ),
    focusedBorder: OutlineInputBorder(
      borderRadius: BorderRadius.circular(8.0),
      borderSide: BorderSide(color: primaryBlue, width: 2.0),
    ),
    contentPadding: EdgeInsets.all(spaceS),
  ),
)
```

## App Bar Styles

### Standard App Bar
```dart
AppBar(
  backgroundColor: Colors.white,
  elevation: 0.5,
  title: Text(
    'Title',
    style: TextStyle(
      color: textPrimary,
      fontSize: headlineMedium,
      fontWeight: semiBold,
    ),
  ),
  iconTheme: IconThemeData(color: textPrimary),
)
```

### Bottom Navigation Bar
```dart
BottomNavigationBar(
  type: BottomNavigationBarType.fixed,
  backgroundColor: Colors.white,
  selectedItemColor: primaryBlue,
  unselectedItemColor: textSecondary,
  showSelectedLabels: true,
  showUnselectedLabels: true,
  items: [
    BottomNavigationBarItem(
      icon: Icon(Icons.home),
      label: 'Home',
    ),
    // More items...
  ],
)
```

## Component Examples

### Vehicle Type Card
```dart
Container(
  width: 120,
  margin: EdgeInsets.only(right: spaceS),
  padding: EdgeInsets.all(spaceS),
  decoration: BoxDecoration(
    color: Colors.white,
    borderRadius: BorderRadius.circular(12.0),
    border: Border.all(color: lightGrey),
  ),
  child: Column(
    mainAxisAlignment: MainAxisAlignment.center,
    children: [
      Container(
        width: 40,
        height: 40,
        decoration: BoxDecoration(
          color: backgroundGrey,
          borderRadius: BorderRadius.circular(20.0),
        ),
        child: Icon(Icons.car_crash, color: textSecondary),
      ),
      SizedBox(height: spaceXS),
      Text(
        'UberX',
        style: TextStyle(fontWeight: bold),
      ),
      SizedBox(height: spaceXXS),
      Text(
        '412.50',
        style: TextStyle(color: textSecondary),
      ),
      SizedBox(height: spaceXXS),
      Text(
        '3 min',
        style: TextStyle(color: textSecondary, fontSize: bodySmall),
      ),
    ],
  ),
)
```

### Trip Request Modal
```dart
Container(
  padding: EdgeInsets.all(spaceL),
  decoration: BoxDecoration(
    color: Colors.white,
    borderRadius: BorderRadius.vertical(top: Radius.circular(20.0)),
  ),
  child: Column(
    mainAxisSize: MainAxisSize.min,
    children: [
      // Countdown timer
      Text(
        '00:30',
        style: TextStyle(
          fontSize: displaySmall,
          fontWeight: bold,
        ),
      ),
      
      SizedBox(height: spaceM),
      
      // Fare estimate
      Text(
        '418.50',
        style: TextStyle(fontSize: displayLarge, fontWeight: extraBold),
      ),
      
      SizedBox(height: spaceS),
      
      // Rider info
      ListTile(
        leading: CircleAvatar(
          backgroundImage: NetworkImage('https://...'),
        ),
        title: Text('Alice', style: TextStyle(fontWeight: semiBold)),
        subtitle: Row(
          children: [
            Icon(Icons.star, color: Colors.amber, size: 16),
            SizedBox(width: spaceXXS),
            Text('4.8'),
          ],
        ),
      ),
      
      SizedBox(height: spaceS),
      
      // Action buttons
      Row(
        children: [
          Expanded(
            child: ElevatedButton(
              style: ElevatedButton.styleFrom(
                backgroundColor: successGreen,
                foregroundColor: textWhite,
                padding: EdgeInsets.all(spaceS),
              ),
              onPressed: () {},
              child: Text('Accept'),
            ),
          ),
          SizedBox(width: spaceS),
          Expanded(
            child: OutlinedButton(
              style: OutlinedButton.styleFrom(
                padding: EdgeInsets.all(spaceS),
              ),
              onPressed: () {},
              child: Text('Decline'),
            ),
          ),
        ],
      ),
    ],
  ),
)
```

## Implementation Notes

1. **Consistency**: Use the same spacing, colors, and typography throughout the app
2. **Accessibility**: Ensure sufficient contrast for text and interactive elements
3. **Performance**: Use `const` widgets where possible for better performance
4. **Responsiveness**: Use `MediaQuery` and `LayoutBuilder` for responsive layouts
5. **Theming**: Create a custom `ThemeData` for easy theming

## Next Steps

1. Create a `theme.dart` file with all design system constants
2. Implement custom widgets for reusable components
3. Create a component library for consistent UI elements
4. Add dark mode support
5. Implement accessibility features