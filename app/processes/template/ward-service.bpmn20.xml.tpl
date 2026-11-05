<?xml version="1.0" encoding="UTF-8"?>
<!--
============================================================================
VNeGov — Chính Quyền Số
Copyright (C) 2026  HUTECH-FOSS 2026

Licensed under the Apache License, Version 2.0 (the "License");
you may not use this file except in compliance with the License.
You may obtain a copy of the License at

    http://www.apache.org/licenses/LICENSE-2.0

Unless required by applicable law or agreed to in writing, software
distributed under the License is distributed on an "AS IS" BASIS,
WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
See the License for the specific language governing permissions and
limitations under the License.

SPDX-License-Identifier: Apache-2.0
For more information, visit: https://github.com/ttadev24/VNeGov
============================================================================
-->
<definitions xmlns="http://www.omg.org/spec/BPMN/20100524/MODEL"
             xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
             xmlns:flowable="http://flowable.org/bpmn"
             targetNamespace="https://vnegov.local/processes">
  <process id="{{processId}}" name="{{processName}}" isExecutable="true" flowable:candidateStarterGroups="citizen">

    <startEvent id="start">
      <extensionElements>
{{startFields}}
        <flowable:formProperty id="wardCode" name="Phường/xã" type="string" writable="false"/>
      </extensionElements>
    </startEvent>
    <sequenceFlow id="toNotes" sourceRef="start" targetRef="ai-notes"/>

    <!-- AI notes for the officer; if no worker answers within 2 minutes the officer gets the file anyway. -->
    <serviceTask id="ai-notes" name="Rà soát hồ sơ (AI)" flowable:type="external-worker" flowable:topic="ai-notes"/>
    <boundaryEvent id="aiNotesTimeout" attachedToRef="ai-notes" cancelActivity="true">
      <timerEventDefinition><timeDuration>PT2M</timeDuration></timerEventDefinition>
    </boundaryEvent>
    <sequenceFlow id="notesDone" sourceRef="ai-notes" targetRef="review"/>
    <sequenceFlow id="notesTimedOut" sourceRef="aiNotesTimeout" targetRef="review"/>

    <!-- The BFF stores the deciding officer as review_by when this task completes. -->
    <userTask id="review" name="Cán bộ xử lý hồ sơ" flowable:candidateGroups="officer">
      <extensionElements>
        <flowable:formProperty id="decision" name="Quyết định" type="enum" required="true">
          <flowable:value id="duyet" name="Duyệt"/>
          <flowable:value id="tra-lai" name="Trả lại để bổ sung"/>
          <flowable:value id="tu-choi" name="Từ chối"/>
        </flowable:formProperty>
        <flowable:formProperty id="comment" name="Ý kiến" type="string"/>
      </extensionElements>
    </userTask>
    <sequenceFlow id="toDecision" sourceRef="review" targetRef="gwDecision"/>

    <exclusiveGateway id="gwDecision"/>
    <sequenceFlow id="returned" sourceRef="gwDecision" targetRef="supplement">
      <conditionExpression xsi:type="tFormalExpression">${decision == 'tra-lai'}</conditionExpression>
    </sequenceFlow>
    <sequenceFlow id="rejected" sourceRef="gwDecision" targetRef="end-rejected">
      <conditionExpression xsi:type="tFormalExpression">${decision == 'tu-choi'}</conditionExpression>
    </sequenceFlow>

    <userTask id="supplement" name="Bổ sung hồ sơ" flowable:assignee="${initiator}">
      <extensionElements>
{{startFields}}
      </extensionElements>
    </userTask>
    <sequenceFlow id="resubmitted" sourceRef="supplement" targetRef="ai-notes"/>

<!-- issue:begin -->
    <sequenceFlow id="approved" sourceRef="gwDecision" targetRef="issue">
      <conditionExpression xsi:type="tFormalExpression">${decision == 'duyet'}</conditionExpression>
    </sequenceFlow>
    <serviceTask id="issue" name="Cấp giấy" flowable:type="external-worker" flowable:topic="issue-document"/>
    <sequenceFlow id="toIssued" sourceRef="issue" targetRef="gwIssued"/>
    <!-- The worker always answers with `issued`; a failed issue goes back to the officer. -->
    <exclusiveGateway id="gwIssued" default="notIssued"/>
    <sequenceFlow id="wasIssued" sourceRef="gwIssued" targetRef="end-approved">
      <conditionExpression xsi:type="tFormalExpression">${issued == true}</conditionExpression>
    </sequenceFlow>
    <sequenceFlow id="notIssued" sourceRef="gwIssued" targetRef="review"/>
    <endEvent id="end-approved" name="Đã cấp giấy"/>
<!-- issue:end -->
<!-- direct:begin -->
    <sequenceFlow id="approved" sourceRef="gwDecision" targetRef="end-approved">
      <conditionExpression xsi:type="tFormalExpression">${decision == 'duyet'}</conditionExpression>
    </sequenceFlow>
    <endEvent id="end-approved" name="Đã duyệt"/>
<!-- direct:end -->
    <endEvent id="end-rejected" name="Từ chối"/>
  </process>
</definitions>
