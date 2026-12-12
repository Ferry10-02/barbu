class UserProfile {
  final String id;
  final String? nip;
  final String fullName;
  final String email;
  final String role;
  final String unitKerja;
  final String? phone;
  final bool isActive;

  const UserProfile({
    required this.id,
    this.nip,
    required this.fullName,
    required this.email,
    required this.role,
    required this.unitKerja,
    this.phone,
    required this.isActive,
  });

  factory UserProfile.fromJson(Map<String, dynamic> json) {
    return UserProfile(
      id: (json['id'] ?? '').toString(),
      nip: json['nip']?.toString(),
      fullName: (json['full_name'] ?? '').toString(),
      email: (json['email'] ?? '').toString(),
      role: (json['role'] ?? 'petugas').toString(),
      unitKerja: (json['unit_kerja'] ?? '').toString(),
      phone: json['phone']?.toString(),
      isActive: json['is_active'] == true,
    );
  }
}

class StorageLocation {
  final String id;
  final String code;
  final String name;
  final String building;
  final String room;
  final String? rack;
  final int capacity;
  final String? description;
  final bool isActive;

  const StorageLocation({
    required this.id,
    required this.code,
    required this.name,
    required this.building,
    required this.room,
    this.rack,
    required this.capacity,
    this.description,
    required this.isActive,
  });

  factory StorageLocation.fromJson(Map<String, dynamic> json) {
    return StorageLocation(
      id: (json['id'] ?? '').toString(),
      code: (json['code'] ?? '').toString(),
      name: (json['name'] ?? '').toString(),
      building: (json['building'] ?? '').toString(),
      room: (json['room'] ?? '').toString(),
      rack: json['rack']?.toString(),
      capacity: (json['capacity'] as num?)?.toInt() ?? 0,
      description: json['description']?.toString(),
      isActive: json['is_active'] != false,
    );
  }
}

class CaseRecord {
  final String id;
  final String caseReferenceNumber;
  final String title;
  final String caseType;
  final String status;
  final String handlingUnit;
  final String? notes;

  const CaseRecord({
    required this.id,
    required this.caseReferenceNumber,
    required this.title,
    required this.caseType,
    required this.status,
    required this.handlingUnit,
    this.notes,
  });

  factory CaseRecord.fromJson(Map<String, dynamic> json) {
    return CaseRecord(
      id: (json['id'] ?? '').toString(),
      caseReferenceNumber: (json['case_reference_number'] ?? '').toString(),
      title: (json['title'] ?? '').toString(),
      caseType: (json['case_type'] ?? '').toString(),
      status: (json['status'] ?? 'AKTIF').toString(),
      handlingUnit: (json['handling_unit'] ?? '').toString(),
      notes: json['notes']?.toString(),
    );
  }
}

class EvidencePhoto {
  final String id;
  final String evidenceId;
  final String fileName;
  final String mimeType;
  final int fileSizeBytes;
  final String? caption;
  final String? signedUrl;
  final String createdAt;

  const EvidencePhoto({
    required this.id,
    required this.evidenceId,
    required this.fileName,
    required this.mimeType,
    required this.fileSizeBytes,
    this.caption,
    this.signedUrl,
    required this.createdAt,
  });

  factory EvidencePhoto.fromJson(Map<String, dynamic> json) {
    return EvidencePhoto(
      id: (json['id'] ?? '').toString(),
      evidenceId: (json['evidence_id'] ?? '').toString(),
      fileName: (json['file_name'] ?? '').toString(),
      mimeType: (json['mime_type'] ?? '').toString(),
      fileSizeBytes: (json['file_size_bytes'] as num?)?.toInt() ?? 0,
      caption: json['caption']?.toString(),
      signedUrl: json['signed_url']?.toString(),
      createdAt: (json['created_at'] ?? '').toString(),
    );
  }
}

class EvidenceItem {
  final String id;
  final String registrationCode;
  final String qrToken;
  final String name;
  final String category;
  final String description;
  final String? caseId;
  final String? caseReferenceNumber;
  final String receivedDate;
  final String initialCondition;
  final String currentCondition;
  final String managementStatus;
  final String? storageLocationId;
  final String? locationName;
  final String recordedBy;
  final String? recorderName;
  final String? verifierName;
  final String? verifiedAt;
  final String? notes;
  final String createdAt;
  final String updatedAt;
  final List<EvidencePhoto> photos;

  const EvidenceItem({
    required this.id,
    required this.registrationCode,
    required this.qrToken,
    required this.name,
    required this.category,
    required this.description,
    this.caseId,
    this.caseReferenceNumber,
    required this.receivedDate,
    required this.initialCondition,
    required this.currentCondition,
    required this.managementStatus,
    this.storageLocationId,
    this.locationName,
    required this.recordedBy,
    this.recorderName,
    this.verifierName,
    this.verifiedAt,
    this.notes,
    required this.createdAt,
    required this.updatedAt,
    this.photos = const [],
  });

  bool get isEditable =>
      managementStatus == 'DRAFT' || managementStatus == 'PERLU_PERBAIKAN';

  factory EvidenceItem.fromJson(Map<String, dynamic> json) {
    final photosList = (json['photos'] as List<dynamic>? ?? [])
        .map((e) => EvidencePhoto.fromJson(e as Map<String, dynamic>))
        .toList();
    return EvidenceItem(
      id: (json['id'] ?? '').toString(),
      registrationCode: (json['registration_code'] ?? '').toString(),
      qrToken: (json['qr_token'] ?? '').toString(),
      name: (json['name'] ?? '').toString(),
      category: (json['category'] ?? '').toString(),
      description: (json['description'] ?? '').toString(),
      caseId: json['case_id']?.toString(),
      caseReferenceNumber: json['case_reference_number']?.toString(),
      receivedDate: (json['received_date'] ?? '').toString(),
      initialCondition: (json['initial_condition'] ?? 'BAIK').toString(),
      currentCondition: (json['current_condition'] ?? 'BAIK').toString(),
      managementStatus: (json['management_status'] ?? 'DRAFT').toString(),
      storageLocationId: json['storage_location_id']?.toString(),
      locationName: json['location_name']?.toString(),
      recordedBy: (json['recorded_by'] ?? '').toString(),
      recorderName: json['recorder_name']?.toString(),
      verifierName: json['verifier_name']?.toString(),
      verifiedAt: json['verified_at']?.toString(),
      notes: json['notes']?.toString(),
      createdAt: (json['created_at'] ?? '').toString(),
      updatedAt: (json['updated_at'] ?? '').toString(),
      photos: photosList,
    );
  }
}

class EvidenceTransfer {
  final String id;
  final String evidenceId;
  final String? evidenceName;
  final String? evidenceCode;
  final String? fromLocationId;
  final String? fromLocationName;
  final String toLocationId;
  final String? toLocationName;
  final String handedOverBy;
  final String? handedOverName;
  final String? receivedBy;
  final String? receivedByName;
  final String requestedAt;
  final String? confirmedAt;
  final String itemCondition;
  final String? notes;
  final String status;
  final String? rejectionReason;

  const EvidenceTransfer({
    required this.id,
    required this.evidenceId,
    this.evidenceName,
    this.evidenceCode,
    this.fromLocationId,
    this.fromLocationName,
    required this.toLocationId,
    this.toLocationName,
    required this.handedOverBy,
    this.handedOverName,
    this.receivedBy,
    this.receivedByName,
    required this.requestedAt,
    this.confirmedAt,
    required this.itemCondition,
    this.notes,
    required this.status,
    this.rejectionReason,
  });

  factory EvidenceTransfer.fromJson(Map<String, dynamic> json) {
    return EvidenceTransfer(
      id: (json['id'] ?? '').toString(),
      evidenceId: (json['evidence_id'] ?? '').toString(),
      evidenceName: json['evidence_name']?.toString(),
      evidenceCode: json['evidence_code']?.toString(),
      fromLocationId: json['from_location_id']?.toString(),
      fromLocationName: json['from_location_name']?.toString(),
      toLocationId: (json['to_location_id'] ?? '').toString(),
      toLocationName: json['to_location_name']?.toString(),
      handedOverBy: (json['handed_over_by'] ?? '').toString(),
      handedOverName: json['handed_over_name']?.toString(),
      receivedBy: json['received_by']?.toString(),
      receivedByName: json['received_by_name']?.toString(),
      requestedAt: (json['requested_at'] ?? '').toString(),
      confirmedAt: json['confirmed_at']?.toString(),
      itemCondition: (json['item_condition'] ?? 'BAIK').toString(),
      notes: json['notes']?.toString(),
      status: (json['status'] ?? 'DIAJUKAN').toString(),
      rejectionReason: json['rejection_reason']?.toString(),
    );
  }
}

class VerificationRecord {
  final String id;
  final String action;
  final String previousStatus;
  final String newStatus;
  final String? reason;
  final String createdAt;

  const VerificationRecord({
    required this.id,
    required this.action,
    required this.previousStatus,
    required this.newStatus,
    this.reason,
    required this.createdAt,
  });

  factory VerificationRecord.fromJson(Map<String, dynamic> json) {
    return VerificationRecord(
      id: (json['id'] ?? '').toString(),
      action: (json['action'] ?? '').toString(),
      previousStatus: (json['previous_status'] ?? '').toString(),
      newStatus: (json['new_status'] ?? '').toString(),
      reason: json['reason']?.toString(),
      createdAt: (json['created_at'] ?? '').toString(),
    );
  }
}

class DashboardSummary {
  final int totalEvidence;
  final int pendingVerification;
  final int storedVerified;
  final int inTransfer;
  final int needsRevision;
  final List<Map<String, dynamic>> byCategory;
  final List<Map<String, dynamic>> byStatus;

  const DashboardSummary({
    required this.totalEvidence,
    required this.pendingVerification,
    required this.storedVerified,
    required this.inTransfer,
    required this.needsRevision,
    required this.byCategory,
    required this.byStatus,
  });

  factory DashboardSummary.fromJson(Map<String, dynamic> json) {
    return DashboardSummary(
      totalEvidence: (json['total_evidence'] as num?)?.toInt() ?? 0,
      pendingVerification: (json['pending_verification'] as num?)?.toInt() ?? 0,
      storedVerified: (json['stored_verified'] as num?)?.toInt() ?? 0,
      inTransfer: (json['in_transfer'] as num?)?.toInt() ?? 0,
      needsRevision: (json['needs_revision'] as num?)?.toInt() ?? 0,
      byCategory: List<Map<String, dynamic>>.from(json['by_category'] ?? []),
      byStatus: List<Map<String, dynamic>>.from(json['by_status'] ?? []),
    );
  }
}

class NotificationItem {
  final String id;
  final String type;
  final String title;
  final String message;
  final String entityId;
  final String createdAt;

  const NotificationItem({
    required this.id,
    required this.type,
    required this.title,
    required this.message,
    required this.entityId,
    required this.createdAt,
  });

  factory NotificationItem.fromJson(Map<String, dynamic> json) {
    return NotificationItem(
      id: (json['id'] ?? '').toString(),
      type: (json['type'] ?? '').toString(),
      title: (json['title'] ?? '').toString(),
      message: (json['message'] ?? '').toString(),
      entityId: (json['entity_id'] ?? '').toString(),
      createdAt: (json['created_at'] ?? '').toString(),
    );
  }
}

class PaginationMeta {
  final int page;
  final int limit;
  final int total;
  final int totalPages;

  const PaginationMeta({
    required this.page,
    required this.limit,
    required this.total,
    required this.totalPages,
  });

  factory PaginationMeta.fromJson(Map<String, dynamic>? json) {
    if (json == null) {
      return const PaginationMeta(page: 1, limit: 15, total: 0, totalPages: 1);
    }
    return PaginationMeta(
      page: (json['page'] as num?)?.toInt() ?? 1,
      limit: (json['limit'] as num?)?.toInt() ?? 15,
      total: (json['total'] as num?)?.toInt() ?? 0,
      totalPages: (json['total_pages'] as num?)?.toInt() ?? 1,
    );
  }
}
