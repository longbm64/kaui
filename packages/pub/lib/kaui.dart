import 'package:flutter/material.dart';

class KauiColors {
  static const primary = Color(0xFF2563EB);
  static const surface = Color(0xFFFFFFFF);
  static const textMain = Color(0xFF0F172A);
  static const textMuted = Color(0xFF64748B);
  static const border = Color(0xFFE2E8F0);
  static const success = Color(0xFF059669);
  static const error = Color(0xFFDC2626);
}

class KauiSpacing {
  static const s1 = 4.0;
  static const s2 = 8.0;
  static const s3 = 12.0;
  static const s4 = 16.0;
  static const s6 = 24.0;
}

class KauiTypography {
  static const double display = 30.0;
  static const double header = 24.0;
  static const double heading = 20.0;
  static const double title = 18.0;
  static const double subtitle = 16.0;
  static const double body = 14.0;
  static const double caption = 12.0;
  static const double overline = 11.0;

  static TextTheme textTheme() => const TextTheme(
        displaySmall: TextStyle(fontSize: display, fontWeight: FontWeight.w700, height: 1.25),
        headlineMedium: TextStyle(fontSize: header, fontWeight: FontWeight.w700, height: 1.25),
        headlineSmall: TextStyle(fontSize: heading, fontWeight: FontWeight.w600, height: 1.25),
        titleLarge: TextStyle(fontSize: title, fontWeight: FontWeight.w600, height: 1.25),
        titleMedium: TextStyle(fontSize: subtitle, fontWeight: FontWeight.w500, height: 1.5),
        bodyLarge: TextStyle(fontSize: subtitle, fontWeight: FontWeight.w400, height: 1.5),
        bodyMedium: TextStyle(fontSize: body, fontWeight: FontWeight.w400, height: 1.5),
        bodySmall: TextStyle(fontSize: caption, fontWeight: FontWeight.w400, height: 1.5),
        labelSmall: TextStyle(fontSize: overline, fontWeight: FontWeight.w600, height: 1.25),
      );
}

class KauiTheme {
  static ThemeData light() => ThemeData(
        useMaterial3: true,
        colorScheme: ColorScheme.fromSeed(seedColor: KauiColors.primary),
        textTheme: KauiTypography.textTheme(),
        inputDecorationTheme: const InputDecorationTheme(border: OutlineInputBorder()),
      );

  static ThemeData dark() => ThemeData(
        useMaterial3: true,
        brightness: Brightness.dark,
        colorScheme: ColorScheme.fromSeed(seedColor: KauiColors.primary, brightness: Brightness.dark),
        textTheme: KauiTypography.textTheme(),
      );
}

class KauiButton extends StatelessWidget {
  const KauiButton({super.key, required this.label, this.onPressed, this.loading = false});
  final String label;
  final VoidCallback? onPressed;
  final bool loading;

  @override
  Widget build(BuildContext context) => FilledButton(
        onPressed: loading ? null : onPressed,
        child: loading ? const SizedBox(width: 16, height: 16, child: CircularProgressIndicator(strokeWidth: 2)) : Text(label),
      );
}

class KauiCard extends StatelessWidget {
  const KauiCard({super.key, required this.child});
  final Widget child;
  @override
  Widget build(BuildContext context) => Card(child: Padding(padding: const EdgeInsets.all(KauiSpacing.s4), child: child));
}

class KauiTextField extends StatelessWidget {
  const KauiTextField({super.key, this.label, this.controller, this.obscureText = false});
  final String? label;
  final TextEditingController? controller;
  final bool obscureText;
  @override
  Widget build(BuildContext context) => TextField(controller: controller, obscureText: obscureText, decoration: InputDecoration(labelText: label));
}

class KauiBadge extends StatelessWidget {
  const KauiBadge({super.key, required this.label});
  final String label;
  @override
  Widget build(BuildContext context) => Chip(label: Text(label), visualDensity: VisualDensity.compact);
}

class KauiAlert extends StatelessWidget {
  const KauiAlert({super.key, required this.message, this.isError = false});
  final String message;
  final bool isError;
  @override
  Widget build(BuildContext context) => Container(width: double.infinity, padding: const EdgeInsets.all(KauiSpacing.s3), color: isError ? KauiColors.error.withValues(alpha: .12) : KauiColors.success.withValues(alpha: .12), child: Text(message));
}
